import { supabase } from './supabase';

/** Refunds and adjustments are owner-only actions, recorded with a reason. */
export async function apiRefund(args: {
  customerId: string; amountPaise: number; reason: string; staff: string;
}): Promise<void> {
  const { error } = await supabase.rpc('apply_ledger', {
    p_customer: args.customerId,
    p_type: 'REFUND',
    p_amount: args.amountPaise,
    p_method: 'CASH',
    p_desc: 'Refund',
    p_staff: args.staff,
    p_idem: `refund:${args.customerId}:${Date.now()}`,
    p_reason: args.reason,
    p_session: null,
  });
  if (error) throw error;
}

export async function apiAdjust(args: {
  customerId: string; amountPaise: number; reason: string; staff: string;
}): Promise<void> {
  const { error } = await supabase.rpc('apply_ledger', {
    p_customer: args.customerId,
    p_type: 'ADJUSTMENT',
    p_amount: args.amountPaise,
    p_method: 'SYSTEM',
    p_desc: 'Manual adjustment',
    p_staff: args.staff,
    p_idem: `adj:${args.customerId}:${Date.now()}`,
    p_reason: args.reason,
    p_session: null,
  });
  if (error) throw error;
}
