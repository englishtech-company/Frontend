<!-- @format -->

<template>
  <div class="header">
    <div class="header-content">
      <nav class="navbar navbar-expand">
        <div class="collapse navbar-collapse justify-content-end">
          <ul class="navbar-nav header-right header-actions">
            <li class="nav-item">
              <button
                type="button"
                class="nav-link header-action"
                :aria-label="isDark ? 'Ativar modo claro' : 'Ativar modo escuro'"
                :title="isDark ? 'Ativar modo claro' : 'Ativar modo escuro'"
                @click="mode"
              >
                <i class="fas" :class="isDark ? 'fa-sun' : 'fa-moon'" aria-hidden="true"></i>
              </button>
            </li>
            <NotificationBell />
            <li class="nav-item dropdown header-profile">
              <button
                type="button"
                class="nav-link header-action"
                data-bs-toggle="dropdown"
                aria-label="Menu do usuário"
                aria-expanded="false"
                title="Menu do usuário"
              >
                <i class="fas fa-user" aria-hidden="true"></i>
              </button>
              <div class="dropdown-menu dropdown-menu-right">
                <RouterLink to="/profile" class="dropdown-item ai-icon">
                  <svg
                    id="icon-user1"
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="feather feather-user"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                  <span class="ms-2">Perfil</span>
                </RouterLink>
                <a href="#" class="dropdown-item ai-icon" @click.prevent="logoutHandler">
                  <svg
                    id="icon-logout"
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="feather feather-log-out"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                    <polyline points="16 17 21 12 16 7"></polyline>
                    <line x1="21" y1="12" x2="9" y2="12"></line>
                  </svg>
                  <span class="ms-2">Logout</span>
                </a>
              </div>
            </li>
          </ul>
        </div>
      </nav>
    </div>
  </div>

  <div class="modal fade bd-example-modal-lg" tabindex="-1" role="dialog" aria-modal="true">
    <div class="modal-dialog modal-lg">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title">Job Title</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body">
          <div class="row">
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Company Name<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="Name" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Position<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="Name" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Job Category<span class="text-danger scale5 ms-2">*</span></label>
              <div class="dropdown bootstrap-select nice-select default-select wide form-control solid">
                <JobSelectOption :options="[{ title: 'Choose...' }, { title: 'QA Analyst' }, { title: 'IT Manager' }, { title: 'Systems Analyst' }]" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Job Type<span class="text-danger scale5 ms-2">*</span></label>
              <div class="dropdown bootstrap-select nice-select default-select wide form-control solid">
                <JobSelectOption :options="[{ title: 'Choose...' }, { title: 'Part-Time' }, { title: 'Full-Time' }, { title: 'Freelencer' }]" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">No. of Vancancy<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="Name" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Select Experience<span class="text-danger scale5 ms-2">*</span></label>
              <div class="dropdown bootstrap-select nice-select default-select wide form-control solid dropup">
                <JobSelectOption :options="[{ title: '1 yr' }, { title: '2 yr' }, { title: '3 yr' }, { title: '4 yr' }]" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Posted Date<span class="text-danger scale5 ms-2">*</span></label>
              <div class="input-group">
                <div class="input-group-text"><i class="far fa-clock"></i></div>
                <input type="date" name="datepicker" class="form-control" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Last Date To Apply<span class="text-danger scale5 ms-2">*</span></label>
              <div class="input-group">
                <div class="input-group-text"><i class="far fa-clock"></i></div>
                <input type="date" name="datepicker" class="form-control" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Close Date<span class="text-danger scale5 ms-2">*</span></label>
              <div class="input-group">
                <div class="input-group-text"><i class="far fa-clock"></i></div>
                <input type="date" name="datepicker" class="form-control" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Select Gender:<span class="text-danger scale5 ms-2">*</span></label>
              <div class="dropdown bootstrap-select nice-select default-select wide form-control solid dropup">
                <JobSelectOption :options="[{ title: 'Choose...' }, { title: 'Male' }, { title: 'Female' }]" />
              </div>
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Salary Form<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="$" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Salary To<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="$" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Enter City:<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="$" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Enter State:<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="State" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Enter Counter:<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="State" aria-label="name" />
            </div>
            <div class="col-xl-6 col-md-6 mb-4">
              <label class="form-label font-w600">Enter Education Level:<span class="text-danger scale5 ms-2">*</span></label>
              <input type="text" class="form-control solid" placeholder="Education Level" aria-label="name" />
            </div>
            <div class="col-xl-12 mb-4">
              <label class="form-label font-w600">Description:<span class="text-danger scale5 ms-2">*</span></label>
              <textarea class="form-control solid" rows="5" aria-label="With textarea"></textarea>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-danger light" data-bs-dismiss="modal">Close</button>
          <button type="button" class="btn btn-primary">Save changes</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, watchEffect } from "vue";
import { SVGImage } from "@/constent/Theme";
import { useAuthStore } from "@/stores/auth";
import { RouterLink } from "vue-router";
import router from "@/router";
import JobSelectOption from "@/elements/JobSelectOption.vue";
import NotificationBell from "@/layouts/NotificationBell.vue";
import { useBodyThemeVersion } from "@/composables/useBodyThemeVersion";

export default defineComponent({
  name: "header_",
  components: { RouterLink, JobSelectOption, NotificationBell },
  data() {
    return SVGImage;
  },
  setup() {
    const auth = useAuthStore();
    const { isDark } = useBodyThemeVersion();
    const size = ref(false);
    const title = ref("Dashboard");
    watchEffect(() => {
      const pageTitle = router.currentRoute.value.fullPath.split("/");
      if (pageTitle[1] == "" || pageTitle[1] == "dark") {
        title.value = "Dashboard";
      } else {
        title.value = String(router.currentRoute.value.name == "light" || router.currentRoute.value.name == "dark" ? "Dashboard" : router.currentRoute.value.name);
      }
    });

    return { size, title, isDark, auth };
  },
  methods: {
    fullScreen() {
      this.size = !this.size;
      if (document.querySelector("html")) {
        !document.querySelector("html")?.requestFullscreen() ? document.querySelector("html")?.requestFullscreen() : document.exitFullscreen();
      }
    },
    mode() {
      const isDark = document.body.getAttribute("data-theme-version") === "dark";
      document.body.setAttribute("data-theme-version", isDark ? "light" : "dark");
    },
    async logoutHandler() {
      await this.auth.logout();
      await router.push("/page-login");
    },
  },
});
</script>

<style scoped>
.header-actions {
  --header-action-color: var(--primary);
  --header-action-surface: var(--bs-gray-200);
  --header-action-hover: var(--rgba-primary-1);
  --header-badge-text: var(--bs-white);

  align-items: center;
  flex-direction: row;
  gap: clamp(0.5rem, 1.4vw, 1rem);
}

[data-theme-version="dark"] .header-actions {
  --header-action-surface: color-mix(in srgb, var(--primary) 12%, var(--bs-gray-900));
  --header-action-hover: color-mix(in srgb, var(--primary) 22%, var(--bs-gray-900));
  --header-badge-text: var(--bs-gray-900);
}

.header-actions > :deep(.nav-item) {
  padding: 0;
}

.header-actions :deep(.header-action) {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--header-action-surface);
  color: var(--header-action-color);
  line-height: 1;
}

.header-actions :deep(.header-action > i) {
  font-size: 1.125rem;
}

.header-actions :deep(.header-action:hover),
.header-actions :deep(.header-action[aria-expanded="true"]) {
  background: var(--header-action-hover);
  color: var(--header-action-color);
}

.header-actions :deep(.header-action:focus-visible) {
  outline: 2px solid var(--header-action-color);
  outline-offset: 2px;
}
</style>
