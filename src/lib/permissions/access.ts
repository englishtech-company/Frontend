export const PERMISSIONS = {
  users: {
    view: "users.view",
    create: "users.create",
    update: "users.update",
    delete: "users.delete",
  },
  roles: {
    view: "roles.view",
    create: "roles.create",
    update: "roles.update",
    delete: "roles.delete",
  },
  students: {
    view: "students.view",
    create: "students.create",
    update: "students.update",
    delete: "students.delete",
  },
  teachers: {
    view: "teachers.view",
    create: "teachers.create",
    update: "teachers.update",
    delete: "teachers.delete",
  },
  plans: {
    view: "plans.view",
    create: "plans.create",
    update: "plans.update",
    delete: "plans.delete",
  },
  coupons: {
    view: "coupons.view",
    create: "coupons.create",
    update: "coupons.update",
    delete: "coupons.delete",
  },
  leads: {
    view: "leads.view",
    create: "leads.create",
    update: "leads.update",
    delete: "leads.delete",
  },
  enrollments: {
    view: "enrollments.view",
    create: "enrollments.create",
    update: "enrollments.update",
    delete: "enrollments.delete",
  },
  enrollmentQuestions: {
    view: "enrollment-questions.view",
    create: "enrollment-questions.create",
    update: "enrollment-questions.update",
    delete: "enrollment-questions.delete",
  },
  charges: {
    view: "charges.view",
    create: "charges.create",
    update: "charges.update",
    delete: "charges.delete",
  },
  payments: {
    view: "payments.view",
    create: "payments.create",
    update: "payments.update",
    delete: "payments.delete",
    reverse: "payments.reverse",
  },
  financialAlerts: {
    view: "financial-alerts.view",
  },
  studentDocuments: {
    view: "student-documents.view",
    create: "student-documents.create",
    update: "student-documents.update",
    delete: "student-documents.delete",
  },
  permissions: {
    view: "permissions.view",
  },
  audits: {
    view: "audits.view",
  },
  terms: {
    view: "terms.view",
    create: "terms.create",
  },
  termAcceptances: {
    view: "term-acceptances.view",
  },
  experimentalClasses: {
    view: "experimental-classes.view",
    create: "experimental-classes.create",
    update: "experimental-classes.update",
    delete: "experimental-classes.delete",
  },
  groupClasses: {
    view: "group-classes.view",
    create: "group-classes.create",
    update: "group-classes.update",
    delete: "group-classes.delete",
  },
  lessons: {
    view: "lessons.view",
    create: "lessons.create",
    update: "lessons.update",
    delete: "lessons.delete",
  },
  libraryCategories: {
    view: "library-categories.view",
    create: "library-categories.create",
    update: "library-categories.update",
    delete: "library-categories.delete",
  },
  libraryMaterials: {
    view: "library-materials.view",
    create: "library-materials.create",
    update: "library-materials.update",
    delete: "library-materials.delete",
  },
  makeupClasses: {
    view: "makeup-classes.view",
    create: "makeup-classes.create",
    update: "makeup-classes.update",
    delete: "makeup-classes.delete",
  },
  googleCalendar: {
    view: "google-calendar.view",
    update: "google-calendar.update",
  },
  teacherSchedules: {
    view: "teacher-schedules.view",
  },
  mercadopagoCredentials: {
    view: "mercadopago-credentials.view",
    create: "mercadopago-credentials.create",
    update: "mercadopago-credentials.update",
    delete: "mercadopago-credentials.delete",
  },
} as const;

export type PermissionName =
  | (typeof PERMISSIONS.users)[keyof typeof PERMISSIONS.users]
  | (typeof PERMISSIONS.roles)[keyof typeof PERMISSIONS.roles]
  | (typeof PERMISSIONS.students)[keyof typeof PERMISSIONS.students]
  | (typeof PERMISSIONS.teachers)[keyof typeof PERMISSIONS.teachers]
  | (typeof PERMISSIONS.plans)[keyof typeof PERMISSIONS.plans]
  | (typeof PERMISSIONS.coupons)[keyof typeof PERMISSIONS.coupons]
  | (typeof PERMISSIONS.leads)[keyof typeof PERMISSIONS.leads]
  | (typeof PERMISSIONS.enrollments)[keyof typeof PERMISSIONS.enrollments]
  | (typeof PERMISSIONS.enrollmentQuestions)[keyof typeof PERMISSIONS.enrollmentQuestions]
  | (typeof PERMISSIONS.charges)[keyof typeof PERMISSIONS.charges]
  | (typeof PERMISSIONS.payments)[keyof typeof PERMISSIONS.payments]
  | (typeof PERMISSIONS.financialAlerts)[keyof typeof PERMISSIONS.financialAlerts]
  | (typeof PERMISSIONS.studentDocuments)[keyof typeof PERMISSIONS.studentDocuments]
  | (typeof PERMISSIONS.permissions)[keyof typeof PERMISSIONS.permissions]
  | (typeof PERMISSIONS.audits)[keyof typeof PERMISSIONS.audits]
  | (typeof PERMISSIONS.terms)[keyof typeof PERMISSIONS.terms]
  | (typeof PERMISSIONS.termAcceptances)[keyof typeof PERMISSIONS.termAcceptances]
  | (typeof PERMISSIONS.experimentalClasses)[keyof typeof PERMISSIONS.experimentalClasses]
  | (typeof PERMISSIONS.groupClasses)[keyof typeof PERMISSIONS.groupClasses]
  | (typeof PERMISSIONS.lessons)[keyof typeof PERMISSIONS.lessons]
  | (typeof PERMISSIONS.libraryCategories)[keyof typeof PERMISSIONS.libraryCategories]
  | (typeof PERMISSIONS.libraryMaterials)[keyof typeof PERMISSIONS.libraryMaterials]
  | (typeof PERMISSIONS.makeupClasses)[keyof typeof PERMISSIONS.makeupClasses]
  | (typeof PERMISSIONS.googleCalendar)[keyof typeof PERMISSIONS.googleCalendar]
  | (typeof PERMISSIONS.teacherSchedules)[keyof typeof PERMISSIONS.teacherSchedules]
  | (typeof PERMISSIONS.mercadopagoCredentials)[keyof typeof PERMISSIONS.mercadopagoCredentials];

export const REVENUE_DASHBOARD_PERMISSIONS: readonly PermissionName[] = [
  PERMISSIONS.students.view, PERMISSIONS.payments.view, PERMISSIONS.charges.view, PERMISSIONS.enrollments.view,
];

export function canViewRevenueDashboard(hasPermission: (permission: PermissionName) => boolean): boolean {
  return REVENUE_DASHBOARD_PERMISSIONS.every(hasPermission);
}

export function canAccessPath(
  path: string,
  hasPermission: (
    permission: PermissionName | string
  ) => boolean
): boolean {
  if (path === "/students/revenue-dashboard" || path.startsWith("/students/revenue-dashboard/")) {
    return canViewRevenueDashboard(hasPermission);
  }
  if (path === "/" || path === "") {
    return true;
  }

  if (path === "/users/create") {
    return hasPermission(
      PERMISSIONS.users.create
    );
  }

  if (/^\/users\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.users.update
    );
  }

  if (path.startsWith("/users")) {
    return hasPermission(
      PERMISSIONS.users.view
    );
  }

  if (path === "/roles/create") {
    return hasPermission(
      PERMISSIONS.roles.create
    );
  }

  if (/^\/roles\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.roles.update
    );
  }

  if (path.startsWith("/roles")) {
    return hasPermission(
      PERMISSIONS.roles.view
    );
  }

  if (path === "/students/create") {
    return hasPermission(
      PERMISSIONS.students.create
    );
  }

  if (/^\/students\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.students.update
    );
  }

  if (path.startsWith("/students")) {
    return hasPermission(
      PERMISSIONS.students.view
    );
  }

  if (path === "/teachers/create") {
    return hasPermission(
      PERMISSIONS.teachers.create
    );
  }

  if (/^\/teachers\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.teachers.update
    );
  }

  if (path.startsWith("/teachers")) {
    return hasPermission(
      PERMISSIONS.teachers.view
    );
  }

  if (path.startsWith("/teacher-schedules")) {
    return hasPermission(
      PERMISSIONS.teacherSchedules.view
    );
  }

  if (path === "/plans/create") {
    return hasPermission(
      PERMISSIONS.plans.create
    );
  }

  if (/^\/plans\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.plans.update
    );
  }

  if (path.startsWith("/plans")) {
    return hasPermission(
      PERMISSIONS.plans.view
    );
  }

  if (path === "/coupons/create") {
    return hasPermission(
      PERMISSIONS.coupons.create
    );
  }

  if (/^\/coupons\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.coupons.update
    );
  }

  if (path.startsWith("/coupons")) {
    return hasPermission(
      PERMISSIONS.coupons.view
    );
  }

  if (path === "/leads/create") {
    return hasPermission(
      PERMISSIONS.leads.create
    );
  }

  if (/^\/leads\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.leads.update
    );
  }

  if (path.startsWith("/leads")) {
    return hasPermission(
      PERMISSIONS.leads.view
    );
  }

  if (path === "/enrollments/create") {
    return hasPermission(
      PERMISSIONS.enrollments.create
    );
  }

  if (
    /^\/enrollments\/\d+\/edit$/.test(path)
  ) {
    return hasPermission(
      PERMISSIONS.enrollments.update
    );
  }

  if (path.startsWith("/enrollments")) {
    return hasPermission(
      PERMISSIONS.enrollments.view
    );
  }

  if (
    path === "/enrollment-questions/create"
  ) {
    return hasPermission(
      PERMISSIONS.enrollmentQuestions.create
    );
  }

  if (
    /^\/enrollment-questions\/\d+\/edit$/.test(
      path
    )
  ) {
    return hasPermission(
      PERMISSIONS.enrollmentQuestions.update
    );
  }

  if (
    path.startsWith("/enrollment-questions")
  ) {
    return hasPermission(
      PERMISSIONS.enrollmentQuestions.view
    );
  }

  if (path === "/charges/create") {
    return hasPermission(
      PERMISSIONS.charges.create
    );
  }

  if (/^\/charges\/\d+\/edit$/.test(path)) {
    return hasPermission(
      PERMISSIONS.charges.update
    );
  }

  if (path.startsWith("/charges") || path === "/financial-alerts") {
    return hasPermission(
      PERMISSIONS.charges.view
    );
  }

  if (path === "/payments/create") {
    return hasPermission(
      PERMISSIONS.payments.create
    );
  }

  if (path.startsWith("/payments")) {
    return hasPermission(
      PERMISSIONS.payments.view
    );
  }

  if (path.startsWith("/permissions")) {
    return hasPermission(
      PERMISSIONS.permissions.view
    );
  }

  if (path.startsWith("/audits")) {
    return hasPermission(
      PERMISSIONS.audits.view
    );
  }

  if (path.startsWith("/term-acceptances")) {
    return hasPermission(
      PERMISSIONS.termAcceptances.view
    );
  }

  if (path === "/experimental-classes/create") return hasPermission(PERMISSIONS.experimentalClasses.create);
  if (/^\/experimental-classes\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.experimentalClasses.update);
  if (path.startsWith("/experimental-classes")) return hasPermission(PERMISSIONS.experimentalClasses.view);

  if (path === "/group-classes/create") return hasPermission(PERMISSIONS.groupClasses.create);
  if (/^\/group-classes\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.groupClasses.update);
  if (path.startsWith("/group-classes")) return hasPermission(PERMISSIONS.groupClasses.view);

  if (path.startsWith("/calendar")) return hasPermission(PERMISSIONS.lessons.view);

  if (path === "/lessons/create") return hasPermission(PERMISSIONS.lessons.create);
  if (/^\/lessons\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.lessons.update);
  if (/^\/group-classes\/\d+\/lessons\/create$/.test(path)) return hasPermission(PERMISSIONS.lessons.create);
  if (/^\/group-classes\/\d+\/lessons\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.lessons.update);
  if (/^\/students\/\d+\/lessons\/create$/.test(path)) return hasPermission(PERMISSIONS.lessons.create);
  if (/^\/students\/\d+\/lessons\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.lessons.update);
  if (path.startsWith("/lessons")) return hasPermission(PERMISSIONS.lessons.view);

  if (path === "/library/categories/create") return hasPermission(PERMISSIONS.libraryCategories.create);
  if (/^\/library\/categories\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.libraryCategories.update);
  if (/^\/library\/categories\/\d+$/.test(path)) return hasPermission(PERMISSIONS.libraryCategories.view);
  if (path.startsWith("/library/categories")) return hasPermission(PERMISSIONS.libraryCategories.view);
  if (path === "/library/materials/create") return hasPermission(PERMISSIONS.libraryMaterials.create);
  if (/^\/library\/materials\/\d+\/edit$/.test(path)) return hasPermission(PERMISSIONS.libraryMaterials.update);
  if (path.startsWith("/library/materials")) return hasPermission(PERMISSIONS.libraryMaterials.view);
  if (path.startsWith("/library")) {
    return (
      hasPermission(PERMISSIONS.libraryCategories.view) ||
      hasPermission(PERMISSIONS.libraryMaterials.view)
    );
  }

  return true;
}

export function resolveRoutePermission(
  path: string
): PermissionName | null {
  if (path === "/" || path === "") {
    return null;
  }

  if (path === "/users/create") {
    return PERMISSIONS.users.create;
  }

  if (/^\/users\/\d+\/edit$/.test(path)) {
    return PERMISSIONS.users.update;
  }

  if (path.startsWith("/users")) {
    return PERMISSIONS.users.view;
  }

  if (path === "/roles/create") {
    return PERMISSIONS.roles.create;
  }

  if (/^\/roles\/\d+\/edit$/.test(path)) {
    return PERMISSIONS.roles.update;
  }

  if (path.startsWith("/roles")) {
    return PERMISSIONS.roles.view;
  }

  if (path === "/students/create") {
    return PERMISSIONS.students.create;
  }

  if (
    /^\/students\/\d+\/edit$/.test(path)
  ) {
    return PERMISSIONS.students.update;
  }

  if (path.startsWith("/students")) {
    return PERMISSIONS.students.view;
  }

  if (path === "/teachers/create") {
    return PERMISSIONS.teachers.create;
  }

  if (
    /^\/teachers\/\d+\/edit$/.test(path)
  ) {
    return PERMISSIONS.teachers.update;
  }

  if (path.startsWith("/teachers")) {
    return PERMISSIONS.teachers.view;
  }

  if (path === "/plans/create") {
    return PERMISSIONS.plans.create;
  }

  if (/^\/plans\/\d+\/edit$/.test(path)) {
    return PERMISSIONS.plans.update;
  }

  if (path.startsWith("/plans")) {
    return PERMISSIONS.plans.view;
  }

  if (path === "/coupons/create") {
    return PERMISSIONS.coupons.create;
  }

  if (/^\/coupons\/\d+\/edit$/.test(path)) {
    return PERMISSIONS.coupons.update;
  }

  if (path.startsWith("/coupons")) {
    return PERMISSIONS.coupons.view;
  }

  if (path === "/leads/create") {
    return PERMISSIONS.leads.create;
  }

  if (/^\/leads\/\d+\/edit$/.test(path)) {
    return PERMISSIONS.leads.update;
  }

  if (path.startsWith("/leads")) {
    return PERMISSIONS.leads.view;
  }

  if (path === "/enrollments/create") {
    return PERMISSIONS.enrollments.create;
  }

  if (
    /^\/enrollments\/\d+\/edit$/.test(path)
  ) {
    return PERMISSIONS.enrollments.update;
  }

  if (path.startsWith("/enrollments")) {
    return PERMISSIONS.enrollments.view;
  }

  if (
    path === "/enrollment-questions/create"
  ) {
    return PERMISSIONS.enrollmentQuestions.create;
  }

  if (
    /^\/enrollment-questions\/\d+\/edit$/.test(
      path
    )
  ) {
    return PERMISSIONS.enrollmentQuestions.update;
  }

  if (
    path.startsWith("/enrollment-questions")
  ) {
    return PERMISSIONS.enrollmentQuestions.view;
  }

  if (path === "/charges/create") {
    return PERMISSIONS.charges.create;
  }

  if (/^\/charges\/\d+\/edit$/.test(path)) {
    return PERMISSIONS.charges.update;
  }

  if (path.startsWith("/charges") || path === "/financial-alerts") {
    return PERMISSIONS.charges.view;
  }

  if (path === "/payments/create") {
    return PERMISSIONS.payments.create;
  }

  if (path.startsWith("/payments")) {
    return PERMISSIONS.payments.view;
  }

  if (path.startsWith("/permissions")) {
    return PERMISSIONS.permissions.view;
  }

  if (path.startsWith("/audits")) {
    return PERMISSIONS.audits.view;
  }

  if (path.startsWith("/term-acceptances")) {
    return PERMISSIONS.termAcceptances.view;
  }

  if (path === "/experimental-classes/create") return PERMISSIONS.experimentalClasses.create;
  if (/^\/experimental-classes\/\d+\/edit$/.test(path)) return PERMISSIONS.experimentalClasses.update;
  if (path.startsWith("/experimental-classes")) return PERMISSIONS.experimentalClasses.view;

  if (path === "/group-classes/create") return PERMISSIONS.groupClasses.create;
  if (/^\/group-classes\/\d+\/edit$/.test(path)) return PERMISSIONS.groupClasses.update;
  if (path.startsWith("/group-classes")) return PERMISSIONS.groupClasses.view;

  if (path.startsWith("/calendar")) return PERMISSIONS.lessons.view;
  if (path.startsWith("/teacher-schedules")) return PERMISSIONS.teacherSchedules.view;

  if (path === "/lessons/create") return PERMISSIONS.lessons.create;
  if (/^\/lessons\/\d+\/edit$/.test(path)) return PERMISSIONS.lessons.update;
  if (/^\/group-classes\/\d+\/lessons\/create$/.test(path)) return PERMISSIONS.lessons.create;
  if (/^\/group-classes\/\d+\/lessons\/\d+\/edit$/.test(path)) return PERMISSIONS.lessons.update;
  if (/^\/students\/\d+\/lessons\/create$/.test(path)) return PERMISSIONS.lessons.create;
  if (/^\/students\/\d+\/lessons\/\d+\/edit$/.test(path)) return PERMISSIONS.lessons.update;
  if (path.startsWith("/lessons")) return PERMISSIONS.lessons.view;

  if (path === "/library/categories/create") return PERMISSIONS.libraryCategories.create;
  if (/^\/library\/categories\/\d+\/edit$/.test(path)) return PERMISSIONS.libraryCategories.update;
  if (/^\/library\/categories\/\d+$/.test(path)) return PERMISSIONS.libraryCategories.view;
  if (path.startsWith("/library/categories")) return PERMISSIONS.libraryCategories.view;
  if (path === "/library/materials/create") return PERMISSIONS.libraryMaterials.create;
  if (/^\/library\/materials\/\d+\/edit$/.test(path)) return PERMISSIONS.libraryMaterials.update;
  if (path.startsWith("/library/materials")) return PERMISSIONS.libraryMaterials.view;
  if (path.startsWith("/library")) return PERMISSIONS.libraryCategories.view;

  if (path === "/makeup-classes/create") return PERMISSIONS.makeupClasses.create;
  if (/^\/makeup-classes\/\d+\/edit$/.test(path)) return PERMISSIONS.makeupClasses.update;
  if (path.startsWith("/makeup-classes")) return PERMISSIONS.makeupClasses.view;

  return null;
}
