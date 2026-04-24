import React, { useState } from "react";
import api from "../api";

export default function useCollections() {
  const [collections, setCollections] = useState([]);
  const [collectionsPage, setCollectionsPage] = useState(1);
  const [collectionsCount, setCollectionsCount] = useState(0);
  const [currentCollection, setCurrentCollection] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadCollections = ({ page = 1 } = {}) => {
    setLoading(true);
    return api
      .getCollections({ page })
      .then((res) => {
        const { results, count } = res;
        if (page === 1) {
          setCollections(results);
        } else {
          setCollections((prev) => [...prev, ...results]);
        }
        setCollectionsCount(count);
        return results;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const loadCollection = ({ collection_id }) => {
    setLoading(true);
    return api
      .getCollection({ collection_id })
      .then((res) => {
        setCurrentCollection(res);
        return res;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const createCollection = ({ name, description = "", is_public = false }) => {
    setLoading(true);
    return api
      .createCollection({ name, description, is_public })
      .then((res) => {
        setCollections((prev) => [...prev, res]);
        setCollectionsCount((prev) => prev + 1);
        return res;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const updateCollection = ({
    collection_id,
    name,
    description,
    is_public,
    position,
  }) => {
    setLoading(true);
    return api
      .updateCollection({
        collection_id,
        name,
        description,
        is_public,
        position,
      })
      .then((res) => {
        setCollections((prev) =>
          prev.map((col) => (col.id === collection_id ? res : col)),
        );
        if (currentCollection && currentCollection.id === collection_id) {
          setCurrentCollection(res);
        }
        return res;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const deleteCollection = ({ collection_id, force = false }) => {
    setLoading(true);
    return api
      .deleteCollection({ collection_id, force })
      .then((res) => {
        setCollections((prev) =>
          prev.filter((col) => col.id !== collection_id),
        );
        setCollectionsCount((prev) => prev - 1);
        if (currentCollection && currentCollection.id === collection_id) {
          setCurrentCollection(null);
        }
        return res;
      })
      .catch((err) => {
        if (err && err.recipes_count !== undefined) {
          throw err;
        }
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const addRecipeToCollection = ({ collection_id, recipe_id }) => {
    return api
      .addRecipeToCollection({ collection_id, recipe_id })
      .then((res) => {
        setCollections((prev) =>
          prev.map((col) =>
            col.id === collection_id
              ? { ...col, recipes_count: (col.recipes_count || 0) + 1 }
              : col,
          ),
        );
        return res;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      });
  };

  const removeRecipeFromCollection = ({ collection_id, recipe_id }) => {
    return api
      .removeRecipeFromCollection({ collection_id, recipe_id })
      .then((res) => {
        setCollections((prev) =>
          prev.map((col) =>
            col.id === collection_id
              ? {
                  ...col,
                  recipes_count: Math.max(0, (col.recipes_count || 0) - 1),
                }
              : col,
          ),
        );
        if (
          currentCollection &&
          currentCollection.id === collection_id &&
          currentCollection.recipes
        ) {
          setCurrentCollection((prev) => ({
            ...prev,
            recipes: prev.recipes.filter((recipe) => recipe.id !== recipe_id),
            recipes_count: Math.max(0, (prev.recipes_count || 0) - 1),
          }));
        }
        return res;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      });
  };

  const reorderCollections = ({ collection_ids }) => {
    return api
      .reorderCollections({ collection_ids })
      .then((res) => {
        const newCollections = collection_ids
          .map((id, index) => {
            const col = collections.find((c) => c.id === id);
            return col ? { ...col, position: index + 1 } : col;
          })
          .filter(Boolean);
        setCollections(newCollections);
        return res;
      })
      .catch((err) => {
        const { errors, error } = err;
        if (errors || error) {
          alert(errors || error);
        }
        throw err;
      });
  };

  const isRecipeInCollection = ({ collection_id, recipe_id }) => {
    const collection = collections.find((col) => col.id === collection_id);
    if (!collection) return false;
    if (collection.id === currentCollection?.id && currentCollection?.recipes) {
      return currentCollection.recipes.some(
        (recipe) => recipe.id === recipe_id,
      );
    }
    return false;
  };

  const getCollectionsForRecipe = ({ recipe_id }) => {
    if (!currentCollection || !currentCollection.recipes) {
      return [];
    }
    return collections.filter((col) => {
      if (col.id === currentCollection.id) {
        return currentCollection.recipes.some(
          (recipe) => recipe.id === recipe_id,
        );
      }
      return false;
    });
  };

  return {
    collections,
    setCollections,
    collectionsPage,
    setCollectionsPage,
    collectionsCount,
    setCollectionsCount,
    currentCollection,
    setCurrentCollection,
    loading,
    loadCollections,
    loadCollection,
    createCollection,
    updateCollection,
    deleteCollection,
    addRecipeToCollection,
    removeRecipeFromCollection,
    reorderCollections,
    isRecipeInCollection,
    getCollectionsForRecipe,
  };
}
