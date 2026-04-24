from django.core.handlers.wsgi import WSGIRequest
from django.db.models import Model
from rest_framework.permissions import DjangoModelPermissions  # noqa F401
from rest_framework.permissions import IsAuthenticated  # noqa F401
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.routers import APIRootView


class BanPermission(BasePermission):
    """Базовый класс разрешений с проверкой - забанен ли пользователь."""

    def has_permission(self, request: WSGIRequest, view: APIRootView) -> bool:
        return bool(
            request.method in SAFE_METHODS
            or request.user.is_authenticated
            and request.user.is_active
        )


class AuthorStaffOrReadOnly(BanPermission):
    """
    Разрешение на изменение только для служебного персонала и автора.
    Остальным только чтение объекта.
    """

    def has_object_permission(
        self, request: WSGIRequest, view: APIRootView, obj: Model
    ) -> bool:
        return (
            request.method in SAFE_METHODS
            or request.user.is_authenticated
            and request.user.is_active
            and (request.user == obj.author or request.user.is_staff)
        )


class AdminOrReadOnly(BanPermission):
    """
    Разрешение на создание и изменение только для админов.
    Остальным только чтение объекта.
    """

    def has_object_permission(
        self, request: WSGIRequest, view: APIRootView
    ) -> bool:
        return (
            request.method in SAFE_METHODS
            or request.user.is_authenticated
            and request.user.is_active
            and request.user.is_staff
        )


class OwnerUserOrReadOnly(BanPermission):
    """
    Разрешение на создание и изменение только для админа и пользователя.
    Остальным только чтение объекта.
    """

    def has_object_permission(
        self, request: WSGIRequest, view: APIRootView, obj: Model
    ) -> bool:
        return (
            request.method in SAFE_METHODS
            or request.user.is_authenticated
            and request.user.is_active
            and (request.user == obj or request.user.is_staff)
        )


class CollectionPermission(BanPermission):
    """
    Разрешение для коллекций (подборок рецептов).

    - Публичные коллекции (is_public=True) видны всем пользователям
    - Приватные коллекции (is_public=False) видны только владельцу и администраторам
    - Изменять/удалять коллекцию может только владелец или админ
    - Создавать коллекции могут только авторизованные пользователи
    """

    def has_permission(self, request: WSGIRequest, view: APIRootView) -> bool:
        """Проверяет права на доступ к представлению.

        - Для SAFE_METHODS (GET, HEAD, OPTIONS): разрешено всем
        - Для создания коллекции: только авторизованные активные пользователи
        - Для других действий: только авторизованные активные пользователи

        Args:
            request (WSGIRequest): Объект запроса.
            view (APIRootView): Представление.

        Returns:
            bool: True, если доступ разрешён.
        """
        if request.method in SAFE_METHODS:
            return True

        return (
            request.user.is_authenticated
            and request.user.is_active
        )

    def has_object_permission(
        self, request: WSGIRequest, view: APIRootView, obj: Model
    ) -> bool:
        """Проверяет права на доступ к конкретному объекту коллекции.

        - Для SAFE_METHODS (GET, HEAD, OPTIONS):
          - Публичные коллекции доступны всем
          - Приватные коллекции доступны только владельцу и администраторам
        - Для других действий (PUT, PATCH, DELETE):
          - Только владелец или администратор

        Args:
            request (WSGIRequest): Объект запроса.
            view (APIRootView): Представление.
            obj (Model): Объект коллекции.

        Returns:
            bool: True, если доступ разрешён.
        """
        if request.method in SAFE_METHODS:
            if obj.is_public:
                return True
            return (
                request.user.is_authenticated
                and request.user.is_active
                and (request.user == obj.user or request.user.is_staff)
            )

        return (
            request.user.is_authenticated
            and request.user.is_active
            and (request.user == obj.user or request.user.is_staff)
        )
