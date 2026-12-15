import type { FactReviewStatus, NarrativeOrder } from "@writer-copilot/contracts";

export const REVIEW_LABELS: Record<FactReviewStatus, string> = {
  unreviewed: "Unreviewed",
  confirmed: "Confirmed",
  rejected: "Rejected",
  deferred: "Deferred",
  superseded: "Superseded",
};

export interface OrderState {
  storyOrder: string;
  revealOrder: string;
  manuscriptOrder: string;
}

export function toOrderState(order?: NarrativeOrder): OrderState {
  return {
    storyOrder: order?.storyOrder?.toString() ?? "",
    revealOrder: order?.revealOrder?.toString() ?? "",
    manuscriptOrder: order?.manuscriptOrder?.toString() ?? "",
  };
}

export function fromOrderState(order: OrderState): NarrativeOrder {
  return {
    storyOrder: order.storyOrder.trim() ? Number(order.storyOrder) : null,
    revealOrder: order.revealOrder.trim() ? Number(order.revealOrder) : null,
    manuscriptOrder: order.manuscriptOrder.trim() ? Number(order.manuscriptOrder) : null,
  };
}

export function orderText(value: number | null): string {
  return value === null ? "—" : String(value);
}
