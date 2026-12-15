// src/features/automation/components/AutomationSection.jsx
import { useImperativeHandle, forwardRef } from 'react';
import RuleManager from './RuleManager/RuleManager';
import useRules from '../hooks/useRules';

const AutomationSection = forwardRef(({ categories, triggerGlobalRefresh }, ref) => {
  const {
    rules,
    pagination,
    loading: rulesLoading,
    error: rulesError,
    fetchRules,
    createRule,
    updateRule,
    deleteRule,
    createRuleFromTransaction,
  } = useRules();

  // Expose fetchRules upward to App.jsx via a ref template
  useImperativeHandle(ref, () => ({
    refreshRules: () => fetchRules(),
    createRuleFromTransaction: (ruleData) => createRuleFromTransaction(ruleData),
  }));

  // RuleManager reloads its own page of rules after each change, keeping its search.
  const handleCreateRule = async (ruleData) => {
    const created = await createRule(ruleData);
    if (typeof triggerGlobalRefresh === 'function') await triggerGlobalRefresh();
    return created;
  };

  const handleUpdateRule = (ruleId, ruleData) => updateRule(ruleId, ruleData);

  const handleDeleteRule = async (ruleId) => {
    await deleteRule(ruleId);
    if (typeof triggerGlobalRefresh === 'function') await triggerGlobalRefresh();
  };

  return (
    <RuleManager
      rules={rules}
      pagination={pagination}
      categories={categories}
      onCreateRule={handleCreateRule}
      onUpdateRule={handleUpdateRule}
      onDeleteRule={handleDeleteRule}
      fetchRules={fetchRules}
      loading={rulesLoading}
      error={rulesError}
    />
  );
});

export default AutomationSection;