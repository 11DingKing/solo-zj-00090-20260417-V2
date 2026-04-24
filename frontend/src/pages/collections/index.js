import {
  Title,
  Pagination,
  Container,
  Main,
  Button,
  LinkComponent,
  Icons,
} from "../../components";
import { useCollections, useFormWithValidation } from "../../utils";
import api from "../../api";
import { useEffect, useState, useContext } from "react";
import MetaTags from "react-meta-tags";
import { AuthContext, UserContext } from "../../contexts";
import styles from "./styles.module.css";

const CollectionsPage = ({ history }) => {
  const authContext = useContext(AuthContext);
  const userContext = useContext(UserContext);

  const {
    collections,
    setCollections,
    collectionsCount,
    setCollectionsCount,
    collectionsPage,
    setCollectionsPage,
    loading,
    loadCollections,
    createCollection,
    deleteCollection,
  } = useCollections();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);

  const { values, handleChange, errors, isValid, resetForm, setValues } =
    useFormWithValidation({ name: "", description: "", is_public: false });

  const getCollections = ({ page }) => {
    loadCollections({ page });
  };

  useEffect(
    (_) => {
      getCollections({ page: collectionsPage });
    },
    [collectionsPage],
  );

  const handleCreateCollection = (e) => {
    e.preventDefault();
    if (!isValid) return;

    createCollection({
      name: values.name,
      description: values.description || "",
      is_public: values.is_public || false,
    }).then((_) => {
      setShowCreateModal(false);
      resetForm();
    });
  };

  const handleDeleteClick = (collection) => {
    if (collection.recipes_count > 0) {
      setShowDeleteConfirm(collection);
    } else {
      deleteCollection({ collection_id: collection.id });
    }
  };

  const handleConfirmDelete = (force = false) => {
    if (!showDeleteConfirm) return;

    deleteCollection({
      collection_id: showDeleteConfirm.id,
      force,
    })
      .then((_) => {
        setShowDeleteConfirm(null);
      })
      .catch((err) => {
        if (err && err.recipes_count) {
          console.log("Need confirmation:", err);
        }
      });
  };

  return (
    <Main>
      <Container>
        <MetaTags>
          <title>Мои коллекции</title>
          <meta
            name="description"
            content="Продуктовый помощник - Мои коллекции"
          />
          <meta property="og:title" content="Мои коллекции" />
        </MetaTags>

        <div className={styles.title}>
          <Title title="Мои коллекции" />
          <Button
            modifier="style_blue"
            clickHandler={(_) => setShowCreateModal(true)}
          >
            <Icons.PlusIcon fill="white" /> Создать коллекцию
          </Button>
        </div>

        {loading && <div>Загрузка...</div>}

        {!loading && collections.length === 0 && (
          <div className={styles.emptyState}>
            <p>У вас пока нет коллекций.</p>
            <p>
              Создайте первую коллекцию, чтобы организовать свои любимые
              рецепты.
            </p>
          </div>
        )}

        <div className={styles.collectionList}>
          {collections.map((collection) => (
            <div key={collection.id} className={styles.collectionCard}>
              <div className={styles.collectionCardHeader}>
                <LinkComponent
                  href={`/collections/${collection.id}`}
                  title={collection.name}
                  className={styles.collectionTitle}
                />
                <div className={styles.collectionBadges}>
                  {collection.is_public && (
                    <span className={styles.publicBadge}>Публичная</span>
                  )}
                  {collection.is_owner && (
                    <span className={styles.ownerBadge}>Моя</span>
                  )}
                </div>
              </div>

              {collection.description && (
                <p className={styles.collectionDescription}>
                  {collection.description}
                </p>
              )}

              <div className={styles.collectionFooter}>
                <span className={styles.recipeCount}>
                  {collection.recipes_count || 0} рецептов
                </span>

                {collection.is_owner && (
                  <div className={styles.collectionActions}>
                    <Button
                      modifier="style_light"
                      clickHandler={(_) => {
                        history.push(`/collections/${collection.id}/edit`);
                      }}
                    >
                      Редактировать
                    </Button>
                    <Button
                      modifier="style_danger"
                      clickHandler={(_) => handleDeleteClick(collection)}
                    >
                      Удалить
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {collectionsCount > 0 && (
          <Pagination
            count={collectionsCount}
            limit={20}
            page={collectionsPage}
            onPageChange={(page) => setCollectionsPage(page)}
          />
        )}
      </Container>

      {showCreateModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3>Создать коллекцию</h3>
              <Button
                modifier="style_none"
                clickHandler={(_) => {
                  setShowCreateModal(false);
                  resetForm();
                }}
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleCreateCollection}>
              <div className={styles.formGroup}>
                <label>Название *</label>
                <input
                  type="text"
                  name="name"
                  value={values.name || ""}
                  onChange={handleChange}
                  placeholder="Введите название коллекции"
                  required
                />
                {errors.name && (
                  <span className={styles.error}>{errors.name}</span>
                )}
              </div>

              <div className={styles.formGroup}>
                <label>Описание</label>
                <textarea
                  name="description"
                  value={values.description || ""}
                  onChange={handleChange}
                  placeholder="Опишите вашу коллекцию..."
                  rows={3}
                />
              </div>

              <div className={styles.formGroup}>
                <label>
                  <input
                    type="checkbox"
                    name="is_public"
                    checked={values.is_public || false}
                    onChange={(e) => {
                      setValues({ ...values, is_public: e.target.checked });
                    }}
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
                  clickHandler={(_) => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                >
                  Отмена
                </Button>
                <Button
                  type="submit"
                  modifier="style_blue"
                  disabled={!isValid || !values.name}
                >
                  Создать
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
              <p>
                Коллекция <strong>{showDeleteConfirm.name}</strong> содержит{" "}
                <strong>{showDeleteConfirm.recipes_count}</strong> рецептов.
              </p>
              <p>
                Вы уверены, что хотите удалить эту коллекцию? Это действие
                нельзя отменить.
              </p>
            </div>

            <div className={styles.modalActions}>
              <Button
                modifier="style_light"
                clickHandler={(_) => setShowDeleteConfirm(null)}
              >
                Отмена
              </Button>
              <Button
                modifier="style_danger"
                clickHandler={(_) => handleConfirmDelete(true)}
              >
                Удалить с рецептами
              </Button>
            </div>
          </div>
        </div>
      )}
    </Main>
  );
};

export default CollectionsPage;
