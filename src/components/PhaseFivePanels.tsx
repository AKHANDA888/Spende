import {
  BellRing,
  BookmarkCheck,
  Building2,
  Check,
  Copy,
  History,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  approveAaConsentSandboxApi,
  createAaConsentApi,
  createHouseholdApi,
  deleteMerchantRuleApi,
  fetchAaConsentEventsApi,
  fetchAaOverviewApi,
  fetchHouseholdsApi,
  fetchMerchantRulesApi,
  fetchWeeklyDigestApi,
  joinHouseholdApi,
  removeHouseholdMemberApi,
  revokeAaConsentApi,
  saveMerchantRuleApi,
  updateDigestPreferenceApi,
  updateHouseholdMemberRoleApi,
  type AaConsentEventItem,
  type AaOverviewResponse,
  type HouseholdWorkspaceItem,
  type MerchantRuleItem,
  type WeeklyDigestResponse,
} from '../lib/api';
import {
  ALL_CATEGORIES,
  formatInr,
  type TransactionCategory,
} from '../utils/spendy';

export function PhaseFivePanels({
  onRulesChanged,
}: {
  onRulesChanged?: (rules: MerchantRuleItem[]) => void;
}) {
  // Merchant auto-remember dictionary (Phase 2)
  const [rules, setRules] = useState<MerchantRuleItem[]>([]);
  const [rulePattern, setRulePattern] = useState('');
  const [ruleType, setRuleType] = useState<'vpa' | 'merchant'>('vpa');
  const [ruleCategory, setRuleCategory] = useState<TransactionCategory>('Food & Dining');
  const [ruleBusy, setRuleBusy] = useState(false);

  // Account Aggregator Consent Lifecycle (Phase 5)
  const [aaOverview, setAaOverview] = useState<AaOverviewResponse | null>(null);
  const [selectedFipId, setSelectedFipId] = useState('HDFC-FIP');
  const [selectedFiTypes, setSelectedFiTypes] = useState<string[]>(['DEPOSIT']);
  const [durationMonths, setDurationMonths] = useState(6);
  const [fetchFrequency, setFetchFrequency] = useState<'daily' | 'weekly' | 'on_demand'>('daily');
  const [aaBusy, setAaBusy] = useState(false);
  const [expandedConsentEvents, setExpandedConsentEvents] = useState<Record<string, AaConsentEventItem[]>>({});

  // Shared Household Workspaces (Phase 5)
  const [households, setHouseholds] = useState<HouseholdWorkspaceItem[]>([]);
  const [newHhName, setNewHhName] = useState('');
  const [newHhBudget, setNewHhBudget] = useState('50000');
  const [joinCode, setJoinCode] = useState('');
  const [hhBusy, setHhBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  // Weekly Digest (Phase 5)
  const [digest, setDigest] = useState<WeeklyDigestResponse | null>(null);
  const [digestBusy, setDigestBusy] = useState(false);

  const [panelError, setPanelError] = useState('');
  const [panelNotice, setPanelNotice] = useState('');

  const loadAll = useCallback(async () => {
    const [rulesRes, aaRes, hhRes, digestRes] = await Promise.all([
      fetchMerchantRulesApi().catch(() => []),
      fetchAaOverviewApi().catch(() => null),
      fetchHouseholdsApi().catch(() => []),
      fetchWeeklyDigestApi().catch(() => null),
    ]);
    setRules(rulesRes);
    onRulesChanged?.(rulesRes);
    setAaOverview(aaRes);
    setHouseholds(hhRes);
    setDigest(digestRes);
  }, [onRulesChanged]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddRule = async (e: FormEvent) => {
    e.preventDefault();
    if (rulePattern.trim().length < 2) return;
    setRuleBusy(true);
    setPanelError('');
    try {
      await saveMerchantRuleApi({
        matchPattern: rulePattern.trim(),
        matchType: ruleType,
        category: ruleCategory,
      });
      setRulePattern('');
      const updated = await fetchMerchantRulesApi();
      setRules(updated);
      onRulesChanged?.(updated);
      setPanelNotice('Saved auto-tag rule.');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not save rule.');
    } finally {
      setRuleBusy(false);
    }
  };

  const handleCreateAaConsent = async () => {
    const fip = aaOverview?.fips.find((f) => f.id === selectedFipId) ?? {
      id: selectedFipId,
      name: selectedFipId,
    };
    if (selectedFiTypes.length === 0) {
      setPanelError('Select at least one financial information type.');
      return;
    }
    setAaBusy(true);
    setPanelError('');
    try {
      await createAaConsentApi({
        fipId: fip.id,
        fipName: fip.name,
        fiTypes: selectedFiTypes,
        durationMonths,
        fetchFrequency,
      });
      const updated = await fetchAaOverviewApi();
      setAaOverview(updated);
      setPanelNotice(`Consent request created for ${fip.name}.`);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not create AA consent.');
    } finally {
      setAaBusy(false);
    }
  };

  const handleToggleConsentEvents = async (consentId: string) => {
    if (expandedConsentEvents[consentId]) {
      setExpandedConsentEvents((prev) => {
        const next = { ...prev };
        delete next[consentId];
        return next;
      });
      return;
    }
    try {
      const evs = await fetchAaConsentEventsApi(consentId);
      setExpandedConsentEvents((prev) => ({ ...prev, [consentId]: evs }));
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not load consent history.');
    }
  };

  const handleCreateHousehold = async (e: FormEvent) => {
    e.preventDefault();
    if (newHhName.trim().length < 2) return;
    setHhBusy(true);
    setPanelError('');
    try {
      await createHouseholdApi({
        name: newHhName.trim(),
        monthlyBudgetInr: Math.max(0, Number(newHhBudget) || 0),
      });
      setNewHhName('');
      const updated = await fetchHouseholdsApi();
      setHouseholds(updated);
      setPanelNotice('Household workspace created.');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not create household.');
    } finally {
      setHhBusy(false);
    }
  };

  const handleJoinHousehold = async (e: FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setHhBusy(true);
    setPanelError('');
    try {
      await joinHouseholdApi(joinCode.trim());
      setJoinCode('');
      const updated = await fetchHouseholdsApi();
      setHouseholds(updated);
      setPanelNotice('Joined household workspace.');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Invalid household invite code.');
    } finally {
      setHhBusy(false);
    }
  };

  const handleToggleDigest = async () => {
    if (!digest) return;
    setDigestBusy(true);
    try {
      const enabled = await updateDigestPreferenceApi(!digest.enabled);
      setDigest({ ...digest, enabled });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not update digest preference.');
    } finally {
      setDigestBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {(panelError || panelNotice) && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-xs font-semibold border ${
            panelError
              ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {panelError || panelNotice}
        </div>
      )}

      {/* Phase 2: Private Merchant & VPA Auto-Tag Dictionary */}
      <section aria-label="Saved merchant dictionary" className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <BookmarkCheck className="w-5 h-5 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
              Saved Merchant Dictionary
            </h2>
            <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
              Private auto-categorization rules applied before SMS parsing and statement imports (e.g. <span className="font-mono">ramesh.tea@ybl</span> → Food &amp; Dining).
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleAddRule(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <select
            aria-label="Rule match type"
            value={ruleType}
            onChange={(e) => setRuleType(e.target.value as 'vpa' | 'merchant')}
            className="sm:col-span-2 h-10 px-2.5 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
          >
            <option value="vpa" className="bg-[#FAF8F5] dark:bg-[#1E1712]">UPI VPA</option>
            <option value="merchant" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Merchant</option>
          </select>
          <input
            type="text"
            placeholder={ruleType === 'vpa' ? 'ramesh.tea@ybl' : 'Chai Point'}
            value={rulePattern}
            onChange={(e) => setRulePattern(e.target.value)}
            className="sm:col-span-5 h-10 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
          />
          <select
            aria-label="Assigned category"
            value={ruleCategory}
            onChange={(e) => setRuleCategory(e.target.value as TransactionCategory)}
            className="sm:col-span-3 h-10 px-2.5 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c} className="bg-[#FAF8F5] dark:bg-[#1E1712]">
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={ruleBusy || rulePattern.trim().length < 2}
            className="sm:col-span-2 h-10 px-3 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </form>

        {rules.length === 0 ? (
          <p className="text-xs text-[#6B5E53] dark:text-[#A89D93]">
            No custom rules yet. Add one above or tick &ldquo;Remember category&rdquo; when logging an expense.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {rules.map((r) => (
              <div
                key={r.id}
                className="glass-subpanel rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                    <span className="font-mono text-[11px]">{r.matchPattern}</span>
                  </p>
                  <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                    {r.matchType.toUpperCase()} → {r.category}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete rule ${r.matchPattern}`}
                  onClick={async () => {
                    await deleteMerchantRuleApi(r.id);
                    const updated = rules.filter((item) => item.id !== r.id);
                    setRules(updated);
                    onRulesChanged?.(updated);
                  }}
                  className="p-2 rounded-lg text-[#6B5E53] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Phase 5: RBI Account Aggregator Consent Lifecycle */}
      <section aria-label="Account Aggregator consents" className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Building2 className="w-5 h-5 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                Account Aggregator (AA) Consents
              </h2>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                Consent-based bank &amp; mutual fund sync lifecycle aligned with RBI AA &amp; DPDP Act controls.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300">
            {aaOverview?.adapter.mode === 'live'
              ? `Live · ${aaOverview.adapter.provider}`
              : 'Sandbox Mode'}
          </span>
        </div>

        <div className="glass-subpanel rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Select bank"
              value={selectedFipId}
              onChange={(e) => setSelectedFipId(e.target.value)}
              className="h-10 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            >
              {(aaOverview?.fips ?? [{ id: 'HDFC-FIP', name: 'HDFC Bank' }]).map((f) => (
                <option key={f.id} value={f.id} className="bg-[#FAF8F5] dark:bg-[#1E1712]">
                  {f.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Consent duration"
              value={durationMonths}
              onChange={(e) => setDurationMonths(Number(e.target.value))}
              className="h-10 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            >
              <option value={3} className="bg-[#FAF8F5] dark:bg-[#1E1712]">3 months</option>
              <option value={6} className="bg-[#FAF8F5] dark:bg-[#1E1712]">6 months</option>
              <option value={12} className="bg-[#FAF8F5] dark:bg-[#1E1712]">12 months</option>
            </select>
            <select
              aria-label="Fetch frequency"
              value={fetchFrequency}
              onChange={(e) => setFetchFrequency(e.target.value as 'daily' | 'weekly' | 'on_demand')}
              className="h-10 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            >
              <option value="daily" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Daily fetch</option>
              <option value="weekly" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Weekly fetch</option>
              <option value="on_demand" className="bg-[#FAF8F5] dark:bg-[#1E1712]">On demand</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {(aaOverview?.fiTypes ?? [{ id: 'DEPOSIT', label: 'Savings & Deposit Accounts' }]).map((ft) => {
              const checked = selectedFiTypes.includes(ft.id);
              return (
                <label
                  key={ft.id}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium cursor-pointer inline-flex items-center gap-1.5 ${
                    checked
                      ? 'border-[#F97316]/50 bg-orange-500/12 text-[#EA580C] dark:text-[#FDBA74]'
                      : 'border-[#181310]/10 dark:border-white/10 text-[#6B5E53] dark:text-[#B8AFA6]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedFiTypes((prev) =>
                        prev.includes(ft.id) ? prev.filter((x) => x !== ft.id) : [...prev, ft.id]
                      )
                    }
                    className="accent-[#F97316]"
                  />
                  <span>{ft.label}</span>
                </label>
              );
            })}
          </div>
          <button
            type="button"
            disabled={aaBusy}
            onClick={() => void handleCreateAaConsent()}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{aaBusy ? 'Requesting...' : 'Create Consent Request'}</span>
          </button>
        </div>

        {aaOverview && aaOverview.consents.length > 0 && (
          <div className="space-y-2">
            {aaOverview.consents.map((c) => (
              <div key={c.id} className="glass-subpanel rounded-2xl p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                      {c.purpose}
                    </p>
                    <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] font-mono">
                      {c.fiTypes} · {c.status.toUpperCase()}
                      {c.expiresAt ? ` · expires ${new Date(c.expiresAt).toLocaleDateString('en-IN')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {c.status === 'pending' && aaOverview.adapter.mode === 'sandbox' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await approveAaConsentSandboxApi(c.id);
                          setAaOverview(await fetchAaOverviewApi());
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                      >
                        Approve (Sandbox)
                      </button>
                    )}
                    {c.status !== 'revoked' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeAaConsentApi(c.id);
                          setAaOverview(await fetchAaOverviewApi());
                        }}
                        className="px-2.5 py-1 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-500/10 text-[11px] font-semibold"
                      >
                        Revoke
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleConsentEvents(c.id)}
                      className="px-2.5 py-1 rounded-lg text-[#52473E] dark:text-[#D6CEC5] hover:bg-[#181310]/8 dark:hover:bg-white/10 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <History className="w-3 h-3" aria-hidden="true" />
                      <span>Log</span>
                    </button>
                  </div>
                </div>
                {expandedConsentEvents[c.id] && (
                  <div className="pt-2 border-t border-[#181310]/8 dark:border-white/10 space-y-1">
                    {expandedConsentEvents[c.id].map((ev) => (
                      <p key={ev.id} className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                        <strong className="uppercase">{ev.eventType}</strong> ({ev.provider}): {ev.detail} ·{' '}
                        {new Date(ev.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Phase 5: Shared Household Workspaces & Weekly Digest */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section aria-label="Shared household workspaces" className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <Users className="w-5 h-5 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                Household Budget Workspaces
              </h2>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                Share monthly combined totals with family or a partner using Owner / Editor / Viewer roles — private transactions stay hidden.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <form onSubmit={(e) => void handleCreateHousehold(e)} className="glass-subpanel rounded-2xl p-3 space-y-2">
              <p className="text-[11px] font-bold text-[#181310] dark:text-[#FAF8F5]">Create Household</p>
              <input
                type="text"
                placeholder="e.g. Home Budget"
                value={newHhName}
                onChange={(e) => setNewHhName(e.target.value)}
                className="w-full h-9 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="Monthly ₹"
                  value={newHhBudget}
                  onChange={(e) => setNewHhBudget(e.target.value)}
                  className="flex-1 min-w-0 h-9 px-3 text-xs tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                <button
                  type="submit"
                  disabled={hhBusy || newHhName.trim().length < 2}
                  className="h-9 px-3 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </form>

            <form onSubmit={(e) => void handleJoinHousehold(e)} className="glass-subpanel rounded-2xl p-3 space-y-2">
              <p className="text-[11px] font-bold text-[#181310] dark:text-[#FAF8F5]">Join with Invite Code</p>
              <input
                type="text"
                placeholder="SPD-XXXXXX"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="w-full h-9 px-3 text-xs font-mono glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              <button
                type="submit"
                disabled={hhBusy || joinCode.trim().length < 6}
                className="w-full h-9 px-3 rounded-xl border border-[#F97316]/35 text-[#EA580C] dark:text-[#FB923C] text-xs font-semibold hover:bg-orange-500/10 disabled:opacity-50"
              >
                Join Household
              </button>
            </form>
          </div>

          {households.map((hh) => {
            const pct =
              hh.monthlyBudgetInr > 0
                ? Math.min(100, Math.round((hh.combinedMonthExpenseInr / hh.monthlyBudgetInr) * 100))
                : 0;
            return (
              <div key={hh.id} className="glass-subpanel rounded-2xl p-3.5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#181310] dark:text-[#FAF8F5]">{hh.name}</p>
                    <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
                      Role: <strong className="uppercase">{hh.myRole}</strong> · {hh.memberCount} member(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(hh.inviteCode);
                      setCopiedCode(hh.inviteCode);
                      window.setTimeout(() => setCopiedCode(''), 1800);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[#181310]/10 dark:border-white/15 font-mono text-[11px] inline-flex items-center gap-1"
                  >
                    {copiedCode === hh.inviteCode ? (
                      <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{hh.inviteCode}</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] tabular-nums">
                    <span className="text-[#6B5E53] dark:text-[#B8AFA6]">Combined spend this month</span>
                    <span className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                      {formatInr(hh.combinedMonthExpenseInr)} / {formatInr(hh.monthlyBudgetInr)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1 pt-1 border-t border-[#181310]/8 dark:border-white/10">
                  {hh.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate text-[#52473E] dark:text-[#D6CEC5]">
                        {m.displayName} ({m.email})
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {hh.myRole === 'owner' && m.role !== 'owner' ? (
                          <select
                            aria-label={`Role for ${m.displayName}`}
                            value={m.role}
                            onChange={async (e) => {
                              await updateHouseholdMemberRoleApi(
                                hh.id,
                                m.id,
                                e.target.value as 'editor' | 'viewer'
                              );
                              setHouseholds(await fetchHouseholdsApi());
                            }}
                            className="h-6 px-1.5 text-[10px] glass-input rounded-lg"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        ) : (
                          <span className="uppercase text-[10px] font-bold text-[#6B5E53] dark:text-[#B8AFA6]">
                            {m.role}
                          </span>
                        )}
                        {hh.myRole === 'owner' && m.role !== 'owner' && (
                          <button
                            type="button"
                            aria-label={`Remove ${m.displayName}`}
                            onClick={async () => {
                              await removeHouseholdMemberApi(hh.id, m.id);
                              setHouseholds(await fetchHouseholdsApi());
                            }}
                            className="text-red-500 hover:underline text-[10px]"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* Phase 5: Weekly Crisp Digest Preview */}
        <section aria-label="Weekly digest preview" className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <BellRing className="w-5 h-5 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                  Weekly Digest
                </h2>
                <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                  Calm IST week-over-week summary &amp; top spends.
                </p>
              </div>
            </div>
            {digest && (
              <button
                type="button"
                disabled={digestBusy}
                onClick={() => void handleToggleDigest()}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border transition-colors ${
                  digest.enabled
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-[#181310]/15 dark:border-white/15 text-[#6B5E53] dark:text-[#B8AFA6]'
                }`}
              >
                {digest.enabled ? 'Enabled' : 'Paused'}
              </button>
            )}
          </div>

          {digest ? (
            <div className="glass-subpanel rounded-2xl p-4 space-y-3 text-xs">
              <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] leading-relaxed">
                {digest.headline}
              </p>
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-xl bg-[#181310]/5 dark:bg-white/5 p-2.5">
                  <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93]">Last 7 days</p>
                  <p className="text-sm font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                    {formatInr(digest.thisWeekSpendInr)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#181310]/5 dark:bg-white/5 p-2.5">
                  <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93]">Active days</p>
                  <p className="text-sm font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                    {digest.activeLoggingDays} / 7
                  </p>
                </div>
              </div>
              {digest.topCategories.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[#181310]/8 dark:border-white/10">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5E53] dark:text-[#A89D93]">
                    Top 3 Categories
                  </p>
                  {digest.topCategories.map((tc) => (
                    <div key={tc.category} className="flex justify-between tabular-nums">
                      <span className="text-[#52473E] dark:text-[#D6CEC5]">{tc.category}</span>
                      <span className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
                        {formatInr(tc.amountInr)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93] inline-flex items-center gap-1">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>In-app preview active. Connect an email provider to schedule Monday emails.</span>
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#6B5E53] dark:text-[#A89D93]">Loading digest...</p>
          )}
        </section>
      </div>
    </div>
  );
}
