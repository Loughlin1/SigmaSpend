import { useState, useCallback } from 'react';
import { categoryApi } from '../../../api/client';

export default function useCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const data = await categoryApi.getAll();
      setCategories(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const createCategory = useCallback(async (name, parentId = null) => {
    try {
      await categoryApi.create({ name, parent_id: parentId });
      await fetchCategories(); // Re-fetch entire nested tree structure
    } catch (err) {
      console.error(err);
      throw err;
    }
  }, [fetchCategories]);

  const updateCategory = useCallback(async (id, data) => {
    const updated = await categoryApi.update(id, data);
    await fetchCategories();
    return updated;
  }, [fetchCategories]);

  const deleteCategory = useCallback(async (id, moveTo = null) => {
    await categoryApi.delete(id, moveTo);
    await fetchCategories();
  }, [fetchCategories]);

  return { categories, loading, fetchCategories, createCategory, updateCategory, deleteCategory };
}