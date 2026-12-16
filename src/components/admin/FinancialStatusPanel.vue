<script setup lang="ts">
defineProps<{
  title: string;
  dividedHeading?: boolean;
  description?: string;
}>();
</script>

<template>
  <section class="card financial-status-panel" :aria-label="title">
    <h2
      class="financial-status-panel__title"
      :class="{ 'financial-status-panel__title--divided': dividedHeading }"
    >
      <span class="financial-status-panel__icon" aria-hidden="true">
        <i class="la la-layer-group"></i>
      </span>
      {{ title }}
    </h2>

    <div class="financial-status-panel__actions">
      <div class="financial-status-panel__options" role="group" :aria-label="title">
        <slot />
      </div>
      <div v-if="$slots.secondary" class="financial-status-panel__secondary">
        <slot name="secondary" />
      </div>
    </div>

    <p v-if="description" class="financial-status-panel__description">
      <i class="la la-info-circle" aria-hidden="true"></i>
      <span>{{ description }}</span>
    </p>
  </section>
</template>

<style scoped>
.financial-status-panel {
  --status-accent: var(--primary);
  --status-tint: var(--rgba-primary-1);
  --status-divider: var(--border, var(--bs-gray-200));

  gap: clamp(0.85rem, 1.6vw, 1.4rem);
  height: auto;
  margin-bottom: 1rem;
  padding: clamp(1rem, 2vw, 1.5rem);
  border: 1px solid var(--status-divider);
  border-radius: 0.85rem;
  box-shadow: none;
}

[data-theme-version="dark"] .financial-status-panel {
  --status-accent: color-mix(in srgb, var(--primary) 45%, var(--bs-white));
  --status-tint: color-mix(in srgb, var(--status-accent) 12%, transparent);
  --status-divider: rgb(255 255 255 / 15%);
}

.financial-status-panel__title {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0;
  color: var(--status-accent);
  font-size: clamp(1rem, 1.5vw, 1.25rem);
  font-weight: 700;
}

.financial-status-panel__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.35rem;
  height: 2.35rem;
  border-radius: 0.55rem;
  background: var(--status-tint);
  font-size: 1.45rem;
}

.financial-status-panel__title--divided .financial-status-panel__icon {
  width: auto;
  background: transparent;
}

.financial-status-panel__title--divided::after {
  flex: 1;
  min-width: 1rem;
  height: 1px;
  background: var(--status-divider);
  content: "";
}

.financial-status-panel__actions,
.financial-status-panel__options,
.financial-status-panel__secondary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem;
}

.financial-status-panel__actions {
  justify-content: space-between;
}

.financial-status-panel__secondary {
  margin-inline-start: auto;
}

.financial-status-panel__description {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0;
  padding: 0.65rem 0.8rem;
  border-radius: 0.65rem;
  background: var(--status-tint);
  color: var(--bs-gray-700);
}

[data-theme-version="dark"] .financial-status-panel__description {
  color: var(--bs-gray-300);
}

.financial-status-panel__description i {
  padding-inline-end: 0.7rem;
  border-inline-end: 1px solid var(--status-divider);
  color: var(--status-accent);
  font-size: 1.3rem;
}
</style>
