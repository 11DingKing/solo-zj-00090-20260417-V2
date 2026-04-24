import styles from "./style.module.css";
import { LinkComponent, Icons, Button, TagsContainer } from "../index";
import { useState, useContext, useEffect, useRef } from "react";
import { AuthContext } from "../../contexts";
import api from "../../api";

const Card = ({
  name = "Без названия",
  id,
  image,
  is_favorited,
  is_in_shopping_cart,
  tags,
  cooking_time,
  author = {},
  handleLike,
  handleAddToCart,
  updateOrders,
}) => {
  const authContext = useContext(AuthContext);
  const [showCollectionDropdown, setShowCollectionDropdown] = useState(false);
  const [collections, setCollections] = useState([]);
  const [loadingCollections, setLoadingCollections] = useState(false);
  const [showCreateCollection, setShowCreateCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowCollectionDropdown(false);
        setShowCreateCollection(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const loadCollections = () => {
    if (!authContext) return;

    setLoadingCollections(true);
    api
      .getCollections({ page: 1, limit: 100 })
      .then((res) => {
        const myCollections = res.results.filter((col) => col.is_owner);
        setCollections(myCollections);
      })
      .catch((err) => {
        console.error("Failed to load collections:", err);
      })
      .finally(() => {
        setLoadingCollections(false);
      });
  };

  const handleFavoriteClick = (e) => {
    e.stopPropagation();
    if (!showCollectionDropdown) {
      loadCollections();
    }
    setShowCollectionDropdown(!showCollectionDropdown);
    setShowCreateCollection(false);
  };

  const toggleRecipeInCollection = (collection) => {
    if (!collection) return;

    const isInCollection =
      collection.recipes_count > 0 && currentCollectionHasRecipe(collection.id);

    if (isInCollection) {
      api
        .removeRecipeFromCollection({
          collection_id: collection.id,
          recipe_id: id,
        })
        .then((_) => {
          setCollections((prev) =>
            prev.map((col) =>
              col.id === collection.id
                ? {
                    ...col,
                    recipes_count: Math.max(0, (col.recipes_count || 0) - 1),
                  }
                : col,
            ),
          );
        })
        .catch((err) => {
          const { errors, error } = err;
          if (errors || error) {
            alert(errors || error);
          }
        });
    } else {
      api
        .addRecipeToCollection({
          collection_id: collection.id,
          recipe_id: id,
        })
        .then((_) => {
          setCollections((prev) =>
            prev.map((col) =>
              col.id === collection.id
                ? { ...col, recipes_count: (col.recipes_count || 0) + 1 }
                : col,
            ),
          );
        })
        .catch((err) => {
          const { errors, error } = err;
          if (errors || error) {
            alert(errors || error);
          }
        });
    }
  };

  const currentCollectionHasRecipe = (collectionId) => {
    const collection = collections.find((col) => col.id === collectionId);
    if (!collection) return false;
    return collection.hasRecipe === true;
  };

  const handleCreateCollection = () => {
    if (!newCollectionName.trim()) {
      alert("Введите название коллекции");
      return;
    }

    api
      .createCollection({
        name: newCollectionName.trim(),
        description: "",
        is_public: false,
      })
      .then((newCollection) => {
        const collectionWithRecipe = { ...newCollection, recipes_count: 0 };
        setCollections((prev) => [...prev, collectionWithRecipe]);
        setNewCollectionName("");
        setShowCreateCollection(false);
        toggleRecipeInCollection(collectionWithRecipe);
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
      });
  };

  const hasAnyCollection = collections.length > 0;
  const isInAnyCollection = is_favorited;

  return (
    <div className={styles.card}>
      <LinkComponent
        className={styles.card__title}
        href={`/recipes/${id}`}
        title={
          <div
            className={styles.card__image}
            style={{ backgroundImage: `url(${image})` }}
          />
        }
      />
      <div className={styles.card__body}>
        <LinkComponent
          className={styles.card__title}
          href={`/recipes/${id}`}
          title={name}
        />
        <TagsContainer tags={tags} />
        <div className={styles.card__time}>
          <Icons.ClockIcon /> {cooking_time} мин.
        </div>
        <div className={styles.card__author}>
          <Icons.UserIcon />{" "}
          <LinkComponent
            href={`/user/${author.id}`}
            title={`${author.first_name} ${author.last_name}`}
            className={styles.card__link}
          />
        </div>
      </div>

      <div className={styles.card__footer}>
        {authContext && (
          <Button
            className={styles.card__add}
            modifier={is_in_shopping_cart ? "style_light" : "style_light-blue"}
            clickHandler={(_) => {
              handleAddToCart({
                id,
                toAdd: Number(!is_in_shopping_cart),
                callback: updateOrders,
              });
            }}
            disabled={!authContext}
          >
            {is_in_shopping_cart ? (
              <>
                <Icons.DoneIcon />
                Рецепт добавлен
              </>
            ) : (
              <>
                <Icons.PlusIcon fill="#4A61DD" /> Добавить в покупки
              </>
            )}
          </Button>
        )}

        {authContext && (
          <div className={styles.collectionDropdownWrapper} ref={dropdownRef}>
            <Button
              modifier="style_none"
              className={styles.favoriteButton}
              clickHandler={handleFavoriteClick}
            >
              {isInAnyCollection ? (
                <Icons.StarActiveIcon />
              ) : (
                <Icons.StarIcon />
              )}
            </Button>

            {showCollectionDropdown && (
              <div className={styles.collectionDropdown}>
                <div className={styles.dropdownHeader}>
                  <strong>Добавить в коллекцию</strong>
                </div>

                {loadingCollections ? (
                  <div className={styles.dropdownLoading}>Загрузка...</div>
                ) : (
                  <>
                    {hasAnyCollection ? (
                      <div className={styles.collectionList}>
                        {collections.map((collection) => (
                          <div
                            key={collection.id}
                            className={styles.collectionItem}
                            onClick={() => toggleRecipeInCollection(collection)}
                          >
                            <span className={styles.collectionCheckbox}>
                              {currentCollectionHasRecipe(collection.id) ? (
                                <Icons.CheckIcon />
                              ) : null}
                            </span>
                            <span className={styles.collectionName}>
                              {collection.name}
                            </span>
                            <span className={styles.collectionCount}>
                              ({collection.recipes_count || 0})
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className={styles.noCollections}>
                        У вас пока нет коллекций
                      </div>
                    )}

                    <div className={styles.dropdownDivider}></div>

                    {!showCreateCollection ? (
                      <Button
                        className={styles.createCollectionBtn}
                        modifier="style_light"
                        clickHandler={() => setShowCreateCollection(true)}
                      >
                        <Icons.PlusIcon fill="#4A61DD" /> Создать коллекцию
                      </Button>
                    ) : (
                      <div className={styles.createCollectionForm}>
                        <input
                          type="text"
                          placeholder="Название коллекции"
                          value={newCollectionName}
                          onChange={(e) => setNewCollectionName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleCreateCollection();
                            }
                          }}
                          autoFocus
                        />
                        <div className={styles.createCollectionActions}>
                          <Button
                            modifier="style_light"
                            clickHandler={() => {
                              setShowCreateCollection(false);
                              setNewCollectionName("");
                            }}
                          >
                            Отмена
                          </Button>
                          <Button
                            modifier="style_blue"
                            clickHandler={handleCreateCollection}
                          >
                            Создать
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Card;
