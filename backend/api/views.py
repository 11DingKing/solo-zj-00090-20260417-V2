from api.mixins import AddDelViewMixin
from api.paginators import PageLimitPagination
from api.permissions import (
    AdminOrReadOnly,
    AuthorStaffOrReadOnly,
    CollectionPermission,
    DjangoModelPermissions,
    IsAuthenticated,
    OwnerUserOrReadOnly,
)
from api.serializers import (
    CollectionDetailSerializer,
    CollectionReorderSerializer,
    CollectionSerializer,
    IngredientSerializer,
    RecipeSerializer,
    ShortRecipeSerializer,
    TagSerializer,
    UserSubscribeSerializer,
)
from core.enums import Tuples, UrlQueries
from core.services import create_shoping_list, maybe_incorrect_layout
from django.contrib.auth import get_user_model
from django.core.handlers.wsgi import WSGIRequest
from django.db import transaction
from django.db.models import Q, QuerySet
from django.http.response import HttpResponse
from django.shortcuts import get_object_or_404
from djoser.views import UserViewSet as DjoserUserViewSet
from recipes.models import Carts, Collection, CollectionRecipe, Favorites, Ingredient, Recipe, Tag
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.routers import APIRootView
from rest_framework.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_204_NO_CONTENT,
    HTTP_400_BAD_REQUEST,
    HTTP_403_FORBIDDEN,
    HTTP_404_NOT_FOUND,
)
from rest_framework.viewsets import ModelViewSet, ReadOnlyModelViewSet
from users.models import Subscriptions

User = get_user_model()


class BaseAPIRootView(APIRootView):
    """Базовые пути API приложения."""


class UserViewSet(DjoserUserViewSet, AddDelViewMixin):
    """Работает с пользователями.

    ViewSet для работы с пользователми - вывод таковых,
    регистрация.
    Для авторизованных пользователей —
    возможность подписаться на автора рецепта.
    """

    pagination_class = PageLimitPagination
    permission_classes = (OwnerUserOrReadOnly,)
    add_serializer = UserSubscribeSerializer
    link_model = Subscriptions

    @action(detail=True, permission_classes=(IsAuthenticated,))
    def subscribe(self, request: WSGIRequest, id: int | str) -> Response:
        """Создаёт/удалет связь между пользователями.

        Вызов метода через url: */user/<int:id>/subscribe/.

        Args:
            request (WSGIRequest): Объект запроса.
            id (int):
                id пользователя, на которого желает подписаться
                или отписаться запрашивающий пользователь.

        Returns:
            Responce: Статус подтверждающий/отклоняющий действие.
        """

    @subscribe.mapping.post
    def create_subscribe(
        self, request: WSGIRequest, id: int | str
    ) -> Response:
        return self._create_relation(id)

    @subscribe.mapping.delete
    def delete_subscribe(
        self, request: WSGIRequest, id: int | str
    ) -> Response:
        return self._delete_relation(Q(author__id=id))

    @action(
        ["get", "put", "patch", "delete"],
        detail=False,
        permission_classes=(IsAuthenticated,),
    )
    def me(self, request: WSGIRequest, *args, **kwargs) -> Response:
        self.get_object = self.get_instance
        if request.method == "GET":
            return self.retrieve(request, *args, **kwargs)
        elif request.method == "PUT":
            return self.update(request, *args, **kwargs)
        elif request.method == "PATCH":
            return self.partial_update(request, *args, **kwargs)
        elif request.method == "DELETE":
            return self.destroy(request, *args, **kwargs)

    @action(
        methods=("get",), detail=False, permission_classes=(IsAuthenticated,)
    )
    def subscriptions(self, request: WSGIRequest) -> Response:
        """Список подписок пользоваетеля.

        Вызов метода через url: */user/<int:id>/subscribtions/.

        Args:
            request (WSGIRequest): Объект запроса.

        Returns:
            Responce:
                401 - для неавторизованного пользователя.
                Список подписок для авторизованного пользователя.
        """
        queryset = User.objects.filter(subscribers__user=self.request.user)
        pages = self.paginate_queryset(queryset)
        
        if pages is not None:
            serializer = UserSubscribeSerializer(pages, many=True, context={'request': request})
            return self.get_paginated_response(serializer.data)
        
        serializer = UserSubscribeSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)


class TagViewSet(ReadOnlyModelViewSet):
    """Работает с тэгами.

    Изменение и создание тэгов разрешено только админам.
    """

    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    permission_classes = (AdminOrReadOnly,)


class IngredientViewSet(ReadOnlyModelViewSet):
    """Работет с игридиентами.

    Изменение и создание ингридиентов разрешено только админам.
    """

    queryset = Ingredient.objects.all()
    serializer_class = IngredientSerializer
    permission_classes = (AdminOrReadOnly,)

    def get_queryset(self) -> list[Ingredient]:
        """Получает queryset в соответствии с параметрами запроса.

        Реализован поиск объектов по совпадению в начале названия,
        также добавляются результаты по совпадению в середине.
        При наборе названия в неправильной раскладке - латинские символы
        преобразуются в кириллицу (для стандартной раскладки).
        Также прописные буквы преобразуются в строчные,
        так как все ингридиенты в базе записаны в нижнем регистре.

        Returns:
            list[Ingredient]: Список найденых ингридиентов.
        """
        name: str = self.request.query_params.get(UrlQueries.SEARCH_ING_NAME)
        queryset = self.queryset

        if not name:
            return queryset

        name = maybe_incorrect_layout(name)
        start_queryset = queryset.filter(name__istartswith=name)
        start_names = (ing.name for ing in start_queryset)
        contain_queryset = queryset.filter(name__icontains=name).exclude(
            name__in=start_names
        )
        return list(start_queryset) + list(contain_queryset)


class RecipeViewSet(ModelViewSet, AddDelViewMixin):
    """Работает с рецептами.

    Вывод, создание, редактирование, добавление/удаление
    в избранное и список покупок.
    Отправка текстового файла со списком покупок.
    Для авторизованных пользователей — возможность добавить
    рецепт в избранное и в список покупок.
    Изменять рецепт может только автор или админы.
    """

    queryset = Recipe.objects.select_related("author")
    serializer_class = RecipeSerializer
    permission_classes = (AuthorStaffOrReadOnly,)
    pagination_class = PageLimitPagination
    add_serializer = ShortRecipeSerializer

    def get_queryset(self) -> QuerySet[Recipe]:
        """Получает queryset в соответствии с параметрами запроса.

        Returns:
            QuerySet[Recipe]: Список запрошенных объектов.
        """
        queryset = self.queryset

        tags: list = self.request.query_params.getlist(UrlQueries.TAGS.value)
        if tags:
            queryset = queryset.filter(tags__slug__in=tags).distinct()

        author: str = self.request.query_params.get(UrlQueries.AUTHOR.value)
        if author:
            queryset = queryset.filter(author=author)

        # Следующие фильтры только для авторизованного пользователя
        if self.request.user.is_anonymous:
            return queryset

        is_in_cart: str = self.request.query_params.get(UrlQueries.SHOP_CART)
        if is_in_cart in Tuples.SYMBOL_TRUE_SEARCH.value:
            queryset = queryset.filter(in_carts__user=self.request.user)
        elif is_in_cart in Tuples.SYMBOL_FALSE_SEARCH.value:
            queryset = queryset.exclude(in_carts__user=self.request.user)

        is_favorite: str = self.request.query_params.get(UrlQueries.FAVORITE)
        if is_favorite in Tuples.SYMBOL_TRUE_SEARCH.value:
            queryset = queryset.filter(in_favorites__user=self.request.user)
        if is_favorite in Tuples.SYMBOL_FALSE_SEARCH.value:
            queryset = queryset.exclude(in_favorites__user=self.request.user)

        return queryset

    @action(detail=True, permission_classes=(IsAuthenticated,))
    def favorite(self, request: WSGIRequest, pk: int | str) -> Response:
        """Добавляет/удалет рецепт в `избранное`.

        Вызов метода через url: */recipe/<int:pk>/favorite/.

        Args:
            request (WSGIRequest): Объект запроса.
            pk (int):
                id рецепта, который нужно добавить/удалить из `избранного`.

        Returns:
            Responce: Статус подтверждающий/отклоняющий действие.
        """

    @favorite.mapping.post
    def recipe_to_favorites(
        self, request: WSGIRequest, pk: int | str
    ) -> Response:
        self.link_model = Favorites
        return self._create_relation(pk)

    @favorite.mapping.delete
    def remove_recipe_from_favorites(
        self, request: WSGIRequest, pk: int | str
    ) -> Response:
        self.link_model = Favorites
        return self._delete_relation(Q(recipe__id=pk))

    @action(detail=True, permission_classes=(IsAuthenticated,))
    def shopping_cart(self, request: WSGIRequest, pk: int | str) -> Response:
        """Добавляет/удалет рецепт в `список покупок`.

        Вызов метода через url: */recipe/<int:pk>/shopping_cart/.

        Args:
            request (WSGIRequest): Объект запроса.
            pk (int):
                id рецепта, который нужно добавить/удалить в `корзину покупок`.

        Returns:
            Responce: Статус подтверждающий/отклоняющий действие.
        """

    @shopping_cart.mapping.post
    def recipe_to_cart(self, request: WSGIRequest, pk: int | str) -> Response:
        self.link_model = Carts
        return self._create_relation(pk)

    @shopping_cart.mapping.delete
    def remove_recipe_from_cart(
        self, request: WSGIRequest, pk: int | str
    ) -> Response:
        self.link_model = Carts
        return self._delete_relation(Q(recipe__id=pk))

    @action(methods=("get",), detail=False, permission_classes=(IsAuthenticated,))
    def download_shopping_cart(self, request: WSGIRequest) -> Response:
        """Загружает файл *.txt со списком покупок.

        Считает сумму ингредиентов в рецептах выбранных для покупки.
        Возвращает текстовый файл со списком ингредиентов.
        Вызов метода через url:  */recipes/download_shopping_cart/.

        Args:
            request (WSGIRequest): Объект запроса..

        Returns:
            Responce: Ответ с текстовым файлом.
        """
        user = self.request.user
        if not user.carts.exists():
            return Response(status=HTTP_400_BAD_REQUEST)

        filename = f"{user.username}_shopping_list.txt"
        shopping_list = create_shoping_list(user)
        response = HttpResponse(
            shopping_list, content_type="text.txt; charset=utf-8"
        )
        response["Content-Disposition"] = f"attachment; filename={filename}"
        return response


class CollectionViewSet(ModelViewSet):
    """Работает с коллекциями (подборками рецептов).

    Позволяет создавать, редактировать, удалять коллекции.
    - Публичные коллекции видны всем пользователям
    - Приватные коллекции видны только владельцу
    - Только владелец может изменять/удалять коллекцию
    """

    serializer_class = CollectionSerializer
    permission_classes = (CollectionPermission,)
    pagination_class = PageLimitPagination

    def get_queryset(self) -> QuerySet[Collection]:
        """Получает queryset коллекций.

        - Для неавторизованных пользователей только публичные коллекции
        - Для авторизованных пользователей:
          - Список моих коллекций: мои коллекции + публичные коллекции других
          - Просмотр конкретной коллекции: если публичная или моя
        - Для администраторов: все коллекции

        Returns:
            QuerySet[Collection]: Список коллекций.
        """
        user = self.request.user

        if user.is_anonymous:
            return Collection.objects.filter(is_public=True).order_by(
                "position", "-created_at"
            )

        if user.is_staff:
            return Collection.objects.all().order_by("position", "-created_at")

        return Collection.objects.filter(
            Q(user=user) | Q(is_public=True)
        ).order_by("position", "-created_at")

    def get_serializer_class(self):
        """Возвращает сериализатор в зависимости от действия.

        Returns:
            Serializer: Сериализатор.
        """
        if self.action == "retrieve":
            return CollectionDetailSerializer
        return CollectionSerializer

    def perform_create(self, serializer):
        """Создаёт коллекцию.

        Args:
            serializer: Сериализатор.
        """
        serializer.save(user=self.request.user)

    @action(
        detail=True,
        methods=["post"],
        permission_classes=(IsAuthenticated,),
        url_path="add-recipe",
    )
    def add_recipe(self, request: WSGIRequest, pk: int | str) -> Response:
        """Добавляет рецепт в коллекцию.

        Вызов метода через url: */collections/<int:pk>/add-recipe/.

        Args:
            request (WSGIRequest): Объект запроса (содержит recipe_id).
            pk (int): ID коллекции.

        Returns:
            Response: Статус операции.
        """
        collection = self.get_object()

        if collection.user != request.user and not request.user.is_staff:
            return Response(
                {"error": "Вы не можете добавлять рецепты в эту коллекцию."},
                status=HTTP_403_FORBIDDEN,
            )

        recipe_id = request.data.get("recipe_id")
        if not recipe_id:
            return Response(
                {"error": "Не указан recipe_id."},
                status=HTTP_400_BAD_REQUEST,
            )

        recipe = get_object_or_404(Recipe, id=recipe_id)

        if CollectionRecipe.objects.filter(
            collection=collection, recipe=recipe
        ).exists():
            return Response(
                {"error": "Рецепт уже в этой коллекции."},
                status=HTTP_400_BAD_REQUEST,
            )

        CollectionRecipe.objects.create(collection=collection, recipe=recipe)

        return Response(
            {"detail": "Рецепт добавлен в коллекцию."},
            status=HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["delete"],
        permission_classes=(IsAuthenticated,),
        url_path="remove-recipe/(?P<recipe_id>[^/.]+)",
    )
    def remove_recipe(
        self, request: WSGIRequest, pk: int | str, recipe_id: int | str
    ) -> Response:
        """Удаляет рецепт из коллекции.

        Вызов метода через url: */collections/<int:pk>/remove-recipe/<int:recipe_id>/.

        Args:
            request (WSGIRequest): Объект запроса.
            pk (int): ID коллекции.
            recipe_id (int): ID рецепта.

        Returns:
            Response: Статус операции.
        """
        collection = self.get_object()

        if collection.user != request.user and not request.user.is_staff:
            return Response(
                {"error": "Вы не можете удалять рецепты из этой коллекции."},
                status=HTTP_403_FORBIDDEN,
            )

        collection_recipe = CollectionRecipe.objects.filter(
            collection=collection, recipe__id=recipe_id
        ).first()

        if not collection_recipe:
            return Response(
                {"error": "Рецепт не найден в этой коллекции."},
                status=HTTP_404_NOT_FOUND,
            )

        collection_recipe.delete()

        return Response(
            {"detail": "Рецепт удалён из коллекции."},
            status=HTTP_204_NO_CONTENT,
        )

    @action(
        detail=False,
        methods=["post"],
        permission_classes=(IsAuthenticated,),
        url_path="reorder",
    )
    def reorder(self, request: WSGIRequest) -> Response:
        """Изменяет порядок коллекций.

        Вызов метода через url: */collections/reorder/.

        Args:
            request (WSGIRequest): Объект запроса (содержит collection_ids - список ID).

        Returns:
            Response: Статус операции.
        """
        serializer = CollectionReorderSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)

        collection_ids = serializer.validated_data["collection_ids"]

        with transaction.atomic():
            for index, collection_id in enumerate(collection_ids, start=1):
                Collection.objects.filter(
                    id=collection_id, user=request.user
                ).update(position=index)

        return Response(
            {"detail": "Порядок коллекций обновлён."},
            status=HTTP_200_OK,
        )

    def destroy(self, request: WSGIRequest, *args, **kwargs) -> Response:
        """Удаляет коллекцию.

        Если в коллекции есть рецепты, возвращает ошибку с информацией о количестве рецептов.
        Клиент должен повторно отправить запрос с force=true для подтверждения удаления.

        Args:
            request (WSGIRequest): Объект запроса.

        Returns:
            Response: Статус операции.
        """
        collection = self.get_object()
        recipes_count = collection.collection_recipes.count()

        force = request.query_params.get("force", "false").lower() in (
            "true",
            "1",
        )

        if recipes_count > 0 and not force:
            return Response(
                {
                    "error": "Коллекция содержит рецепты.",
                    "recipes_count": recipes_count,
                    "detail": "Добавьте параметр ?force=true для подтверждения удаления.",
                },
                status=HTTP_400_BAD_REQUEST,
            )

        return super().destroy(request, *args, **kwargs)
