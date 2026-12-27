import type { RouteRecordRaw } from "vue-router";
import { PERMISSIONS } from "@/lib/permissions/access";

/**
 * Domínio: Administrativo
 * Módulos: Usuários, Perfis, Permissões, Auditoria, Aceites
 *
 * Workspaces (Fase 2):
 *   /configuracoes → ConfiguracoesHostView (Usuários + Perfis + Permissões + Auditoria)
 *
 * Aliases legados registrados neste módulo:
 *   /auditoria  → /configuracoes  (agora aponta para o workspace)
 */
export const administrativoRoutes: RouteRecordRaw[] = [
  // ─── Workspace: Configurações ─────────────────────────────────────────────
  // ConfiguracoesHostView consolida Usuários, Perfis, Permissões e Auditoria.
  // O redirect guard do host redireciona para a primeira aba autorizada.
  {
    path: "/configuracoes",
    name: "Configuracoes",
    component: () =>
      import("../views/admin/configuracoes/ConfiguracoesHostView.vue"),
    meta: {
      layout3: "layout3",
      // Permissão mínima para entrar no workspace; o host resolve a aba correta.
      permission: PERMISSIONS.users.view,
    },
  },

  // ─── Usuários ─────────────────────────────────────────────────────────────
  {
    path: "/users",
    name: "Users",
    component: () => import("../views/admin/users/UserList.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.users.view },
  },
  {
    path: "/users/create",
    name: "UserCreate",
    component: () => import("../views/admin/users/UserForm.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.users.create },
  },
  {
    path: "/users/:id/edit",
    name: "UserEdit",
    component: () => import("../views/admin/users/UserForm.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.users.update },
  },

  // ─── Perfis (Roles) ───────────────────────────────────────────────────────
  {
    path: "/roles",
    name: "Roles",
    component: () => import("../views/admin/roles/RoleList.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.roles.view },
  },
  {
    path: "/roles/create",
    name: "RoleCreate",
    component: () => import("../views/admin/roles/RoleForm.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.roles.create },
  },
  {
    path: "/roles/:id/edit",
    name: "RoleEdit",
    component: () => import("../views/admin/roles/RoleForm.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.roles.update },
  },

  // ─── Permissões ───────────────────────────────────────────────────────────
  {
    path: "/permissions",
    name: "Permissions",
    component: () =>
      import("../views/admin/permissions/PermissionList.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.permissions.view },
  },

  // ─── Auditoria ────────────────────────────────────────────────────────────
  // Legacy alias: /auditoria → workspace de Configurações
  {
    path: "/auditoria",
    redirect: "/configuracoes",
  },
  {
    path: "/audits",
    name: "Audits",
    component: () => import("../views/admin/audits/AuditList.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.audits.view },
  },

  // ─── Aceites de Termos de Uso ─────────────────────────────────────────────
  {
    path: "/term-acceptances",
    name: "TermAcceptances",
    component: () =>
      import("../views/admin/term-acceptances/TermAcceptanceList.vue"),
    meta: { layout3: "layout3", permission: PERMISSIONS.termAcceptances.view },
  },
];
