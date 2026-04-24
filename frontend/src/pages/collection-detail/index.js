import {
  Title,
  Pagination,
  Container,
  Main,
  Card,
  Button,
  LinkComponent,
  CardList,
  CheckboxGroup,
} from "../../components";
import { useCollections, useTags } from "../../utils";
import api from "../../api";
import { useEffect, useState, useContext } from "react";
import MetaTags from "react-meta-tags";
import { useParams, useHistory } from "react-router-dom";
import { AuthContext, UserContext } from "../../contexts";
import styles from "./styles.module.css";

const CollectionDetailPage = ({ updateOrders }) => {
  const authContext = useContext(AuthContext);
  const userContext = useContext(UserContext);
  const history = useHistory();
  const { id } = useParams();

  const {
    currentCollection,
    loadCollection,
    removeRecipeFromCollection,
    updateCollection,
    deleteCollection,
  } = useCollections();

  const {
    value: tagsValue,
    handleChange: handleTagsChange,
    setValue: setTagsValue,
  } = useTags();
  const [recipes, setRecipes] = useState([]);
  const [recipesPage, setRecipesPage] = useState(1);
  const [recipesCount, setRecipesCount] = useState(0);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editValues, setEditValues] = useState({
    name: "",
    description: "",
    is_public: false,
  });

  useEffect(
    (_) => {
      if (id) {
        loadCollection({ collection_id: id });
      }
    },
    [id],
  );

  useEffect(
    (_) => {
      if (currentCollection) {
        setRecipes(currentCollection.recipes || []);
        setRecipesCount(currentCollection.recipes?.length || 0);
        setEditValues({
          name: currentCollection.name || "",
          description: currentCollection.description || "",
          is_public: currentCollection.is_public || false,
        });
      }
    },
    [currentCollection],
  );

  useEffect((_) => {
    api.getTags().then((tags) => {
      setTagsValue(tags.map((tag) => ({ ...tag, value: true })));
    });
  }, []);

  const handleRemoveRecipe = (recipe_id) => {
    if (!currentCollection) return;

    removeRecipeFromCollection({
      collection_id: currentCollection.id,
      recipe_id,
    });
  };

  const handleEditCollection = (e) => {
    e.preventDefault();
    if (!currentCollection) return;

    updateCollection({
      collection_id: currentCollection.id,
      name: editValues.name,
      description: editValues.description,
      is_public: editValues.is_public,
    }).then((_) => {
      setShowEditModal(false);
    });
  };

  const handleDeleteCollection = () => {
    if (!currentCollection) return;

    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = () => {
    if (!currentCollection) return;

    const recipesCount = currentCollection.recipes_count || 0;
    const force = recipesCount > 0;

    deleteCollection({
      collection_id: currentCollection.id,
      force,
    })
      .then((_) => {
        history.push("/collections");
      })
      .catch((err) => {
        if (err && err.recipes_count !== undefined) {
          setCurrentCollection({
            ...currentCollection,
            recipes_count: err.recipes_count,
          });
        } else {
          const { errors, error } = err;
          if (errors || error) {
            alert(errors || error);
          }
          setShowDeleteConfirm(false);
        }
      });
  };

  const handleLike = ({ id: recipe_id, toLike }) => {
    console.log("Like action for recipe:", recipe_id, "toLike:", toLike);
  };

  const handleAddToCart = ({ id: recipe_id, toAdd, callback }) => {
    const method = toAdd
      ? api.addToOrders.bind(api)
      : api.removeFromOrders.bind(api);
    method({ id: recipe_id })
      .then((res) => {
        const recipesUpdated = recipes.map((recipe) => {
          if (recipe.id === recipe_id) {
            return { ...recipe, is_in_shopping_cart: toAdd };
          }
          return recipe;
        });
        setRecipes(recipesUpdated);
        callback && callback(toAdd);
      })
      .catch((err) => {
        const { errors } = err;
        if (errors) {
          alert(errors);
        }
      });
  };

  if (!currentCollection) {
    return (
      <Main>
        <Container>
          <div>Загрузка...</div>
        </Container>
      </Main>
    );
  }

  return (
    <Main>
      <Container>
        <MetaTags>
          <title>{currentCollection.name} - Коллекция</title>
          <meta
            name="description"
            content={
              currentCollection.description ||
              `Коллекция ${currentCollection.name}`
            }
          />
          <meta property="og:title" content={currentCollection.name} />
        </MetaTags>

        <div className={styles.collectionHeader}>
          <div className={styles.collectionInfo}>
            <Title title={currentCollection.name} />
            {currentCollection.description && (
              <p className={styles.collectionDescription}>
                {currentCollection.description}
              </p>
            )}
            <div className={styles.collectionMeta}>
              <span>{currentCollection.recipes_count || 0} рецептов</span>
              {currentCollection.is_public && (
                <span className={styles.publicBadge}>Публичная коллекция</span>
              )}
            </div>
          </div>

          {currentCollection.is_owner && (
            <div className={styles.collectionActions}>
              <Button
                modifier="style_light"
                clickHandler={(_) => setShowEditModal(true)}
              >
                Редактировать
              </Button>
              <Button
                modifier="style_danger"
                clickHandler={handleDeleteCollection}
              >
                Удалить
              </Button>
            </div>
          )}
        </div>

        <div className={styles.title}>
          <CheckboxGroup values={tagsValue} handleChange={handleTagsChange} />
        </div>

        {recipes.length === 0 ? (
          <div className={styles.emptyState}>
            <p>В этой коллекции пока нет рецептов.</p>
            {currentCollection.is_owner && (
              <p>Перейдите к любому рецепту и добавьте его в эту коллекцию.</p>
            )}
          </div>
        ) : (
          <CardList>
            {recipes.map((card) => (
              <div key={card.id} className={styles.recipeCardWrapper}>
                <Card
                  {...card}
                  updateOrders={updateOrders}
                  handleLike={handleLike}
                  handleAddToCart={handleAddToCart}
                />
                {currentCollection.is_owner && (
                  <Button
                    className={styles.removeRecipeBtn}
                    modifier="style_none"
                    clickHandler={(_) => handleRemoveRecipe(card.id)}
                  >
                    ✕ Убрать из коллекции
                  </Button>
                )}
              </div>
            ))}
          </CardList>
        )}

        {recipesCount > 6 && (
          <Pagination
            count={recipesCount}
            limit={6}
            page={recipesPage}
            onPageChange={(page) => setRecipesPage(page)}
          />
        )}
      </Container>

      {showEditModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3>Редактировать коллекцию</h3>
              <Button
                modifier="style_none"
                clickHandler={(_) => setShowEditModal(false)}
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleEditCollection}>
              <div className={styles.formGroup}>
                <label>Название *</label>
                <input
                  type="text"
                  value={editValues.name || ""}
                  onChange={(e) =>
                    setEditValues({ ...editValues, name: e.target.value })
                  }
                  placeholder="Введите название коллекции"
                  required
                />
              </div>

              <div className={styles.formGroup}>
                <label>Описание</label>
                <textarea
                  value={editValues.description || ""}
                  onChange={(e) =>
                    setEditValues({
                      ...editValues,
                      description: e.target.value,
                    })
                  }
                  placeholder="Опишите вашу коллекцию..."
                  rows={3}
                />
              </div>

              <div className={styles.formGroup}>
                <label>
                  <input
                    type="checkbox"
                    checked={editValues.is_public || false}
                    onChange={(e) =>
                      setEditValues({
                        ...editValues,
                        is_public: e.target.checked,
                      })
                    }
                  />
                  Публичная коллекция
                </label>
                <p className={styles.helpText}>
                  Публичные коллекции видны всем пользователям.
                </p>
              </div>

              <div className={styles.modalActions}>
                <Button
                  type="button"
                  modifier="style_light"
                  clickHandler={(_) => setShowEditModal(false)}
                >
                  Отмена
                </Button>
                <Button
                  type="submit"
                  modifier="style_blue"
                  disabled={!editValues.name}
                >
                  Сохранить
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3>Удалить коллекцию</h3>
            </div>

            <div className={styles.modalContent}>
              {(currentCollection.recipes_count || 0) > 0 ? (
                <>
                  <p>
                    Коллекция <strong>{currentCollection.name}</strong> содержит{" "}
                    <strong>{currentCollection.recipes_count}</strong> рецептов.
                  </p>
                  <p>
                    Вы уверены, что хотите удалить эту коллекцию вместе с
                    рецептами? Это действие нельзя отменить.
                  </p>
                </>
              ) : (
                <p>
                  Вы уверены, что хотите удалить коллекцию{" "}
                  <strong>{currentCollection.name}</strong>?
                </p>
              )}
            </div>

            <div className={styles.modalActions}>
              <Button
                modifier="style_light"
                clickHandler={(_) => setShowDeleteConfirm(false)}
              >
                Отмена
              </Button>
              <Button
                modifier="style_danger"
                clickHandler={handleConfirmDelete}
              >
                {(currentCollection.recipes_count || 0) > 0
                  ? "Удалить с рецептами"
                  : "Удалить"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Main>
  );
};

export default CollectionDetailPage;
