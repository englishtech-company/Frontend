<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    id?: string;
    modelValue: string;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  {
    id: undefined,
    required: false,
    disabled: false,
    placeholder: "HH:MM",
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function onInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const digits = input.value.replace(/\D/g, "").slice(0, 4);
  const formatted =
    digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;

  input.value = formatted;

  if (formatted && !TIME_24H_REGEX.test(formatted) && formatted.length === 5) {
    input.setCustomValidity("Informe um horário válido no formato 24h (00:00 a 23:59).");
  } else {
    input.setCustomValidity("");
  }

  emit("update:modelValue", formatted);
}
</script>

<template>
  <input
    :id="props.id"
    type="text"
    inputmode="numeric"
    maxlength="5"
    pattern="^([01]\d|2[0-3]):[0-5]\d$"
    class="form-control"
    :value="props.modelValue"
    :placeholder="props.placeholder"
    :required="props.required"
    :disabled="props.disabled"
    @input="onInput"
  />
</template>
