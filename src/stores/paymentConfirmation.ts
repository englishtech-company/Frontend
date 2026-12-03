import { defineStore } from "pinia";
import { shallowRef } from "vue";
import type { Payment } from "@/lib/types";

export const usePaymentConfirmationStore = defineStore("paymentConfirmation", () => {
  const savedPayment = shallowRef<Pick<Payment, "charge_id" | "amount"> | null>(null);

  function takeSavedPayment() {
    const payment = savedPayment.value;
    savedPayment.value = null;
    return payment;
  }

  return { savedPayment, takeSavedPayment };
});
