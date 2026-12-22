// Port 1:1 of macOS ConflictMergeEngine.swift for deterministic cross-device conflict safety
import { decodePayloadBase64, encodePayloadBase64 } from './syncCrypto.js';
import { createId } from './ledger.js';

export const TOMBSTONE_RETENTION_DAYS = 90;

export function defaultRetainedUntil(isoTimestamp) {
  const baseMs = Date.parse(isoTimestamp) || Date.now();
  return new Date(baseMs + TOMBSTONE_RETENTION_DAYS * 86400_000).toISOString();
}

export function safeCategoryId(requested, type, categories = []) {
  if (type === 'transfer') return null;
  if (!requested) return type === 'income' ? 'cat_sys_lainnya' : 'cat_sys_others';
  if (categories.some((c) => c.id === requested)) return requested;
  return type === 'income' ? 'cat_sys_lainnya' : 'cat_sys_others';
}

function remoteIsNewerTimestamp(localTx, localDeviceId, remoteTx, remoteOp) {
  const localTS = localTx.updatedAt || localTx.createdAt || '';
  const remoteTS = remoteTx.updatedAt || remoteOp.hlcTimestamp || '';
  if (remoteTS !== localTS) {
    return remoteTS > localTS;
  }
  const lDev = localTx.updatedByDeviceId || localDeviceId || '';
  const rDev = remoteTx.updatedByDeviceId || remoteOp.deviceId || '';
  return rDev > lDev;
}

function unionReceiptIds(a = [], b = []) {
  const seen = new Set();
  const out = [];
  for (const id of [...a, ...b]) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function transactionsEqual(a, b) {
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function mergeCritical(localVal, remoteVal, baseVal, hasBase) {
  if (localVal === remoteVal) return { val: localVal, conflicted: false };
  if (hasBase) {
    const localChanged = localVal !== baseVal;
    const remoteChanged = remoteVal !== baseVal;
    if (localChanged && !remoteChanged) return { val: localVal, conflicted: false };
    if (remoteChanged && !localChanged) return { val: remoteVal, conflicted: false };
  }
  return { val: localVal, conflicted: true };
}

export function applyRemoteTransactionOp(op, state, { localDeviceId, appliedOpIds, existingTombstone }) {
  if (appliedOpIds.has(op.opId)) {
    return { kind: 'alreadyApplied', opId: op.opId };
  }

  const nextState = { ...state, transactions: [...(state.transactions || [])] };
  const nowISO = new Date().toISOString();

  if (op.op === 'delete') {
    const idx = nextState.transactions.findIndex((t) => t.id === op.entityId);
    if (idx >= 0) {
      const localTx = { ...nextState.transactions[idx] };
      const localRev = localTx.revision ?? 1;
      // Edit wins over delete when concurrent local edit exceeds deleter's baseRevision
      if (localRev > op.baseRevision) {
        localTx.revision = Math.max(localRev, op.revision) + 1;
        localTx.updatedAt = nowISO;
        localTx.updatedByDeviceId = localDeviceId;
        nextState.transactions[idx] = localTx;

        const tombstone = {
          tombstoneKey: `transaction:${op.entityId}`,
          entityType: 'transaction',
          entityId: op.entityId,
          baseRevision: op.baseRevision,
          deletedAt: op.hlcTimestamp,
          deletedByDeviceId: op.deviceId,
          retainedUntil: defaultRetainedUntil(op.hlcTimestamp)
        };
        const conflict = {
          id: createId('cfl'),
          entityType: 'transaction',
          entityId: op.entityId,
          activePayloadJSON: encodePayloadBase64(localTx),
          preservedPayloadJSON: encodePayloadBase64(tombstone),
          reason: 'edit_vs_delete_kept_local_edit',
          detectedAt: nowISO,
          resolved: false
        };
        return { kind: 'keptLocalEditOverDelete', state: nextState, kept: localTx, conflict };
      }

      nextState.transactions.splice(idx, 1);
      const tombstone = {
        tombstoneKey: `transaction:${op.entityId}`,
        entityType: 'transaction',
        entityId: op.entityId,
        baseRevision: Math.max(localRev, op.baseRevision),
        deletedAt: op.hlcTimestamp,
        deletedByDeviceId: op.deviceId,
        retainedUntil: defaultRetainedUntil(op.hlcTimestamp)
      };
      return { kind: 'deletedWithTombstone', state: nextState, tombstone };
    }

    const tombstone = {
      tombstoneKey: `transaction:${op.entityId}`,
      entityType: 'transaction',
      entityId: op.entityId,
      baseRevision: Math.max(existingTombstone?.baseRevision ?? 0, op.baseRevision),
      deletedAt: (existingTombstone?.deletedAt || '') > op.hlcTimestamp ? existingTombstone.deletedAt : op.hlcTimestamp,
      deletedByDeviceId: op.deviceId,
      retainedUntil: defaultRetainedUntil(op.hlcTimestamp)
    };
    return { kind: 'mergedTombstone', state: nextState, tombstone };
  }

  // Upsert
  const remoteRaw = decodePayloadBase64(op.payloadJSON);
  if (!remoteRaw) {
    throw new Error(`INVALID_SYNC_OP: Missing payloadJSON for upsert op ${op.opId}`);
  }
  const remoteTx = {
    ...remoteRaw,
    categoryId: safeCategoryId(remoteRaw.categoryId, remoteRaw.type, nextState.categories),
    revision: remoteRaw.revision ?? op.revision,
    updatedAt: remoteRaw.updatedAt ?? op.hlcTimestamp,
    updatedByDeviceId: remoteRaw.updatedByDeviceId ?? op.deviceId
  };

  if (existingTombstone) {
    const remoteRev = remoteTx.revision ?? op.revision;
    if (remoteRev > existingTombstone.baseRevision) {
      remoteTx.revision = Math.max(remoteRev, existingTombstone.baseRevision) + 1;
      nextState.transactions.unshift(remoteTx);
      const conflict = {
        id: createId('cfl'),
        entityType: 'transaction',
        entityId: op.entityId,
        activePayloadJSON: encodePayloadBase64(remoteTx),
        preservedPayloadJSON: encodePayloadBase64(existingTombstone),
        reason: 'edit_vs_delete_restored_remote_edit',
        detectedAt: nowISO,
        resolved: false
      };
      return { kind: 'restoredRemoteEditOverDelete', state: nextState, restored: remoteTx, conflict };
    }
    return { kind: 'keptTombstoneStaleUpsert', state: nextState, tombstone: existingTombstone };
  }

  const localIdx = nextState.transactions.findIndex((t) => t.id === op.entityId);
  if (localIdx < 0) {
    nextState.transactions.unshift(remoteTx);
    return { kind: 'insertedRemote', state: nextState, transaction: remoteTx };
  }

  const localTx = { ...nextState.transactions[localIdx] };
  if (transactionsEqual(localTx, remoteTx)) {
    return { kind: 'acceptedRemote', state: nextState, transaction: localTx };
  }

  const localRev = localTx.revision ?? 1;
  const remoteRev = remoteTx.revision ?? op.revision;
  const baseTx = op.basePayloadJSON ? decodePayloadBase64(op.basePayloadJSON) : null;

  if (baseTx) {
    if (transactionsEqual(localTx, baseTx) && remoteRev >= op.baseRevision) {
      nextState.transactions[localIdx] = remoteTx;
      return { kind: 'acceptedRemote', state: nextState, transaction: remoteTx };
    }
  } else if (remoteRev > localRev && localTx.updatedByDeviceId !== localDeviceId) {
    nextState.transactions[localIdx] = remoteTx;
    return { kind: 'acceptedRemote', state: nextState, transaction: remoteTx };
  }

  const hasBase = Boolean(baseTx);
  const mType = mergeCritical(localTx.type, remoteTx.type, baseTx?.type, hasBase);
  const mAmount = mergeCritical(localTx.amount, remoteTx.amount, baseTx?.amount, hasBase);
  const mDate = mergeCritical(localTx.date, remoteTx.date, baseTx?.date, hasBase);
  const mAccount = mergeCritical(localTx.accountId, remoteTx.accountId, baseTx?.accountId, hasBase);
  const mToAccount = mergeCritical(localTx.toAccountId ?? null, remoteTx.toAccountId ?? null, baseTx?.toAccountId ?? null, hasBase);
  const mCat = mergeCritical(localTx.categoryId ?? null, remoteTx.categoryId ?? null, baseTx?.categoryId ?? null, hasBase);

  const hasCriticalConflict =
    mType.conflicted || mAmount.conflicted || mDate.conflicted ||
    mAccount.conflicted || mToAccount.conflicted || mCat.conflicted;

  const remoteTimeWins = remoteIsNewerTimestamp(localTx, localDeviceId, remoteTx, op);

  if (!hasCriticalConflict) {
    const merged = {
      ...localTx,
      type: mType.val,
      amount: mAmount.val,
      date: mDate.val,
      accountId: mAccount.val,
      toAccountId: mToAccount.val,
      categoryId: mCat.val,
      receiptIds: unionReceiptIds(localTx.receiptIds, remoteTx.receiptIds),
      revision: Math.max(localRev, remoteRev) + 1,
      updatedAt: (localTx.updatedAt || '') > (remoteTx.updatedAt || op.hlcTimestamp)
        ? localTx.updatedAt
        : (remoteTx.updatedAt || op.hlcTimestamp),
      updatedByDeviceId: localDeviceId
    };

    if (baseTx) {
      if (remoteTx.note !== baseTx.note && (localTx.note === baseTx.note || remoteTimeWins)) {
        merged.note = remoteTx.note;
      }
      if (remoteTx.time !== baseTx.time && (localTx.time === baseTx.time || remoteTimeWins)) {
        merged.time = remoteTx.time;
      }
      if (Boolean(remoteTx.recurring) !== Boolean(baseTx.recurring) && (Boolean(localTx.recurring) === Boolean(baseTx.recurring) || remoteTimeWins)) {
        merged.recurring = remoteTx.recurring;
      }
    } else {
      if (!merged.note || (remoteTimeWins && remoteTx.note)) merged.note = remoteTx.note;
      if (remoteTimeWins) merged.time = remoteTx.time;
      merged.recurring = Boolean(localTx.recurring || remoteTx.recurring);
    }

    nextState.transactions[localIdx] = merged;
    return { kind: 'mergedFields', state: nextState, transaction: merged };
  }

  // Critical financial conflict: preserve losing copy (NEVER blind LWW!)
  const pickRemote = remoteTimeWins;
  const active = {
    ...(pickRemote ? remoteTx : localTx),
    receiptIds: unionReceiptIds(localTx.receiptIds, remoteTx.receiptIds),
    revision: Math.max(localRev, remoteRev) + 1,
    conflictState: 'conflict_pending'
  };
  const preserved = {
    ...(pickRemote ? localTx : remoteTx),
    conflictState: 'conflict_preserved'
  };

  nextState.transactions[localIdx] = active;
  const conflict = {
    id: createId('cfl'),
    entityType: 'transaction',
    entityId: op.entityId,
    activePayloadJSON: encodePayloadBase64(active),
    preservedPayloadJSON: encodePayloadBase64(preserved),
    reason: 'concurrent_critical_financial_edit',
    detectedAt: nowISO,
    resolved: false
  };
  return { kind: 'preservedConflictCopy', state: nextState, active, conflict };
}

export function applyRemoteNonTransactionOp(op, state) {
  const next = { ...state };
  const payload = decodePayloadBase64(op.payloadJSON);

  switch (op.entityType) {
    case 'accountGroup':
      if (op.op === 'delete') {
        next.accountGroups = next.accountGroups.filter((g) => g.id !== op.entityId);
        next.accounts = next.accounts.filter((a) => a.groupId !== op.entityId);
      } else if (payload) {
        const idx = next.accountGroups.findIndex((g) => g.id === payload.id);
        next.accountGroups = idx >= 0
          ? next.accountGroups.map((g, i) => (i === idx ? payload : g))
          : [...next.accountGroups, payload];
      }
      return next;

    case 'account':
      if (op.op === 'delete') {
        next.accounts = next.accounts.filter((a) => a.id !== op.entityId);
      } else if (payload) {
        const idx = next.accounts.findIndex((a) => a.id === payload.id);
        next.accounts = idx >= 0
          ? next.accounts.map((a, i) => (i === idx ? payload : a))
          : [...next.accounts, payload];
      }
      return next;

    case 'budget':
      if (op.op === 'delete') {
        next.budgets = next.budgets.filter((b) => b.id !== op.entityId);
        next.categories = next.categories.map((c) => (c.budgetId === op.entityId ? { ...c, budgetId: null } : c));
      } else if (payload) {
        const idx = next.budgets.findIndex((b) => b.id === payload.id);
        next.budgets = idx >= 0
          ? next.budgets.map((b, i) => (i === idx ? payload : b))
          : [...next.budgets, payload];
      }
      return next;

    case 'category':
      if (op.op === 'delete') {
        const target = next.categories.find((c) => c.id === op.entityId);
        if (target && !target.isSystem) {
          const fallback = target.type === 'income' ? 'cat_sys_lainnya' : 'cat_sys_others';
          next.categories = next.categories.filter((c) => c.id !== op.entityId);
          next.transactions = next.transactions.map((t) => (t.categoryId === op.entityId ? { ...t, categoryId: fallback } : t));
        }
      } else if (payload) {
        const idx = next.categories.findIndex((c) => c.id === payload.id);
        next.categories = idx >= 0
          ? next.categories.map((c, i) => (i === idx ? payload : c))
          : [...next.categories, payload];
      }
      return next;

    case 'settings':
      if (op.op === 'upsert' && payload) next.settings = payload;
      return next;

    case 'personalInfo':
      if (op.op === 'upsert' && payload) next.personalInfo = payload;
      return next;

    default:
      return next;
  }
}

export function diffStatesToOutbox(prevState, nextState, { allocBatchSeq, nowISO = new Date().toISOString() }) {
  const ops = [];
  const tombstones = [];
  const devId = nextState.deviceId || prevState.deviceId || createId('dev');
  const stampedState = {
    ...nextState,
    deviceId: devId,
    updatedAt: nowISO,
    transactions: [...(nextState.transactions || [])]
  };

  const makeOp = ({ entityType, entityId, op, baseRevision, revision, basePayload, payload }) => ({
    opId: (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`).toLowerCase(),
    batchSeq: allocBatchSeq(),
    entityType,
    entityId,
    op,
    baseRevision,
    revision,
    hlcTimestamp: nowISO,
    deviceId: devId,
    basePayloadJSON: basePayload ? encodePayloadBase64(basePayload) : null,
    payloadJSON: payload ? encodePayloadBase64(payload) : null,
    status: 'pending',
    createdAt: nowISO,
    retryCount: 0,
    lastError: null,
    lastAttemptAt: null
  });

  // Diff collections (accountGroups, accounts, budgets, categories)
  const diffCollection = (entityType, prevList = [], nextList = []) => {
    const prevMap = new Map(prevList.map((item) => [item.id, item]));
    const nextIds = new Set(nextList.map((item) => item.id));
    for (const item of nextList) {
      const prev = prevMap.get(item.id);
      if (!prev) {
        ops.push(makeOp({ entityType, entityId: item.id, op: 'upsert', baseRevision: 0, revision: 1, payload: item }));
      } else if (JSON.stringify(prev) !== JSON.stringify(item)) {
        ops.push(makeOp({ entityType, entityId: item.id, op: 'upsert', baseRevision: 1, revision: 2, basePayload: prev, payload: item }));
      }
    }
    for (const prev of prevList) {
      if (!nextIds.has(prev.id)) {
        tombstones.push({
          tombstoneKey: `${entityType}:${prev.id}`,
          entityType,
          entityId: prev.id,
          baseRevision: 1,
          deletedAt: nowISO,
          deletedByDeviceId: devId,
          retainedUntil: defaultRetainedUntil(nowISO)
        });
        ops.push(makeOp({ entityType, entityId: prev.id, op: 'delete', baseRevision: 1, revision: 2, basePayload: prev }));
      }
    }
  };

  diffCollection('accountGroup', prevState.accountGroups, stampedState.accountGroups);
  diffCollection('account', prevState.accounts, stampedState.accounts);
  diffCollection('budget', prevState.budgets, stampedState.budgets);
  diffCollection('category', prevState.categories, stampedState.categories);

  // Diff transactions & stamp revision metadata
  const prevTxMap = new Map((prevState.transactions || []).map((t) => [t.id, t]));
  const nextTxIds = new Set(stampedState.transactions.map((t) => t.id));
  stampedState.transactions = stampedState.transactions.map((tx) => {
    const prev = prevTxMap.get(tx.id);
    if (!prev) {
      const stamped = {
        ...tx,
        revision: tx.revision ?? 1,
        updatedAt: nowISO,
        updatedByDeviceId: devId
      };
      ops.push(makeOp({
        entityType: 'transaction',
        entityId: stamped.id,
        op: 'upsert',
        baseRevision: 0,
        revision: stamped.revision,
        payload: stamped
      }));
      return stamped;
    }
    if (JSON.stringify(prev) !== JSON.stringify(tx)) {
      const baseRev = prev.revision ?? 1;
      const nextRev = baseRev + 1;
      const stamped = {
        ...tx,
        revision: nextRev,
        updatedAt: nowISO,
        updatedByDeviceId: devId,
        conflictState: null
      };
      ops.push(makeOp({
        entityType: 'transaction',
        entityId: stamped.id,
        op: 'upsert',
        baseRevision: baseRev,
        revision: nextRev,
        basePayload: prev,
        payload: stamped
      }));
      return stamped;
    }
    return tx;
  });

  for (const prev of prevState.transactions || []) {
    if (!nextTxIds.has(prev.id)) {
      const baseRev = prev.revision ?? 1;
      tombstones.push({
        tombstoneKey: `transaction:${prev.id}`,
        entityType: 'transaction',
        entityId: prev.id,
        baseRevision: baseRev,
        deletedAt: nowISO,
        deletedByDeviceId: devId,
        retainedUntil: defaultRetainedUntil(nowISO)
      });
      ops.push(makeOp({
        entityType: 'transaction',
        entityId: prev.id,
        op: 'delete',
        baseRevision: baseRev,
        revision: baseRev + 1,
        basePayload: prev
      }));
    }
  }

  if (JSON.stringify(prevState.settings) !== JSON.stringify(stampedState.settings)) {
    ops.push(makeOp({ entityType: 'settings', entityId: 'app_settings', op: 'upsert', baseRevision: 1, revision: 2, payload: stampedState.settings }));
  }
  if (JSON.stringify(prevState.personalInfo) !== JSON.stringify(stampedState.personalInfo)) {
    ops.push(makeOp({ entityType: 'personalInfo', entityId: 'personal_info', op: 'upsert', baseRevision: 1, revision: 2, payload: stampedState.personalInfo }));
  }

  return { state: stampedState, outboxOps: ops, tombstones };
}
