import { api } from "@/lib/api";
import {
  appendExact,
  appendLike,
  createListQuery,
} from "@/lib/filters/query";
import { DEFAULT_LIST_LIMIT } from "@/lib/pagination";
import type {
  ApiItemResponse,
  ApiListResponse,
  LibraryCategory,
  LibraryMaterial,
  Paginated,
} from "@/lib/types";

const CATEGORIES = "library-categories";
const MATERIALS = "library-materials";

export const LIBRARY_MATERIALS_PER_PAGE = 30;

export type ListLibraryCategoriesParams = {
  page?: number;
  limit?: number;
  name?: string;
  studentId?: number;
};

export type ListLibraryMaterialsParams = {
  page?: number;
  limit?: number;
  title?: string;
  categoryId?: number;
  categoryName?: string;
  studentId?: number;
};

export type LibraryCategoryPayload = {
  name: string;
  description?: string | null;
  sort_order?: number;
  student_ids?: number[];
};

export type LibraryMaterialPayload = {
  category_id: number;
  title: string;
  description?: string | null;
  file?: File;
};

type LibraryPlucksResponse = {
  action: string;
  status: number;
  msg: string;
  plucks: {
    categories: Record<string, string>;
    students: Record<string, string>;
  };
};

export async function getLibraryCategoryPlucks(): Promise<{
  categories: Record<string, string>;
  students: Record<string, string>;
}> {
  const response = await api<LibraryPlucksResponse>(`/${CATEGORIES}/plucks`);

  return response.plucks;
}

export async function getLibraryMaterialPlucks(): Promise<{
  categories: Record<string, string>;
  students: Record<string, string>;
}> {
  const response = await api<LibraryPlucksResponse>(`/${MATERIALS}/plucks`);

  return response.plucks;
}

export async function listLibraryCategories(
  params: ListLibraryCategoriesParams = {}
): Promise<Paginated<LibraryCategory>> {
  const query = createListQuery(params.page, params.limit ?? DEFAULT_LIST_LIMIT);

  appendLike(query, "name", params.name);
  appendExact(query, "student_id", params.studentId);

  const response = await api<
    ApiListResponse<"library-categories", LibraryCategory>
  >(`/${CATEGORIES}?${query.toString()}`);

  return response["library-categories"];
}

export async function getLibraryCategory(id: number): Promise<LibraryCategory> {
  const response = await api<
    ApiItemResponse<"library-category", LibraryCategory>
  >(`/${CATEGORIES}/${id}`);

  return response["library-category"];
}

export async function createLibraryCategory(
  data: LibraryCategoryPayload
): Promise<LibraryCategory> {
  const response = await api<
    ApiItemResponse<"library-category", LibraryCategory>
  >(`/${CATEGORIES}/create`, { method: "POST", body: data });

  return response["library-category"];
}

export async function updateLibraryCategory(
  id: number,
  data: Partial<LibraryCategoryPayload>
): Promise<LibraryCategory> {
  const response = await api<
    ApiItemResponse<"library-category", LibraryCategory>
  >(`/${CATEGORIES}/${id}`, { method: "PUT", body: data });

  return response["library-category"];
}

export async function deleteLibraryCategory(id: number): Promise<void> {
  await api(`/${CATEGORIES}/${id}`, { method: "DELETE" });
}

export async function listLibraryMaterials(
  params: ListLibraryMaterialsParams = {}
): Promise<Paginated<LibraryMaterial>> {
  const query = createListQuery(
    params.page,
    params.limit ?? LIBRARY_MATERIALS_PER_PAGE
  );

  appendLike(query, "title", params.title);
  appendExact(query, "category_id", params.categoryId);
  appendLike(query, "category_name", params.categoryName);
  appendExact(query, "student_id", params.studentId);

  const response = await api<
    ApiListResponse<"library-materials", LibraryMaterial>
  >(`/${MATERIALS}?${query.toString()}`);

  return response["library-materials"];
}

export async function getLibraryMaterial(id: number): Promise<LibraryMaterial> {
  const response = await api<
    ApiItemResponse<"library-material", LibraryMaterial>
  >(`/${MATERIALS}/${id}`);

  return response["library-material"];
}

export async function createLibraryMaterial(
  data: LibraryMaterialPayload
): Promise<LibraryMaterial> {
  const formData = new FormData();

  formData.append("category_id", String(data.category_id));
  formData.append("title", data.title);

  if (data.description) {
    formData.append("description", data.description);
  }

  if (data.file) {
    formData.append("file", data.file);
  }

  const response = await api<
    ApiItemResponse<"library-material", LibraryMaterial>
  >(`/${MATERIALS}/create`, { method: "POST", body: formData });

  return response["library-material"];
}

export async function updateLibraryMaterial(
  id: number,
  data: Partial<Omit<LibraryMaterialPayload, "file">>
): Promise<LibraryMaterial> {
  const response = await api<
    ApiItemResponse<"library-material", LibraryMaterial>
  >(`/${MATERIALS}/${id}`, { method: "PUT", body: data });

  return response["library-material"];
}

export async function replaceLibraryMaterial(
  id: number,
  file: File
): Promise<LibraryMaterial> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api<
    ApiItemResponse<"library-material", LibraryMaterial>
  >(`/${MATERIALS}/${id}/replace`, { method: "POST", body: formData });

  return response["library-material"];
}

export async function downloadLibraryMaterial(id: number): Promise<Blob> {
  return api<Blob>(`/${MATERIALS}/${id}/download`, {
    responseType: "blob",
  });
}

export async function deleteLibraryMaterial(id: number): Promise<void> {
  await api(`/${MATERIALS}/${id}`, { method: "DELETE" });
}

export function getLibraryCategoryStudents(
  item: LibraryCategory
): NonNullable<LibraryCategory["students"]> {
  return item.relationships?.students ?? item.students ?? [];
}

export function getLibraryMaterialCategory(
  item: LibraryMaterial
): LibraryCategory | null {
  return item.relationships?.category ?? item.category ?? null;
}

export function extractMaterialTitleFromFileName(fileName: string): string {
  const baseName = fileName.trim().split(/[\\/]/).pop() ?? "";
  if (!baseName) {
    return "";
  }

  const lastDotIndex = baseName.lastIndexOf(".");
  if (lastDotIndex <= 0) {
    return baseName.trim();
  }

  return baseName.slice(0, lastDotIndex).trim();
}

const SANDBOX_STORAGE_SHIM = `<script data-englishtech-sandbox-shim>(function(){function m(){var s=Object.create(null);return{get length(){return Object.keys(s).length},key:function(i){var k=Object.keys(s);return i>=0&&i<k.length?k[i]:null},getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null},setItem:function(k,v){s[String(k)]=String(v)},removeItem:function(k){delete s[String(k)]},clear:function(){s=Object.create(null)}}}["localStorage","sessionStorage"].forEach(function(n){try{void window[n].length}catch(e){try{Object.defineProperty(window,n,{configurable:true,value:m()})}catch(_){}}})})();<\\/script>`.replace(
  "<\\/script>",
  "</script>"
);

const SANDBOX_PREVIEW_SHIM = `<script data-englishtech-preview-shim>(function(){try{if(window.speechSynthesis){window.speechSynthesis.speak=function(){};window.speechSynthesis.cancel=function(){}}}catch(_){}try{if(window.HTMLMediaElement&&window.HTMLMediaElement.prototype){window.HTMLMediaElement.prototype.play=function(){return Promise.resolve()}}}catch(_){}})();<\\/script><style data-englishtech-preview-style>html,body{overflow:hidden!important;scrollbar-width:none!important;user-select:none!important}::-webkit-scrollbar{display:none!important}*,*::before,*::after{animation-duration:0.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:0s!important;scroll-behavior:auto!important}</style>`.replace(
  "<\\/script>",
  "</script>"
);

function injectIntoHtmlHead(rawHtml: string, snippet: string): string {
  if (!rawHtml) {
    return "";
  }

  const headMatch = /<head(?:\s[^>]*)?>/i.exec(rawHtml);
  if (headMatch && headMatch.index !== undefined) {
    const insertAt = headMatch.index + headMatch[0].length;
    return `${rawHtml.slice(0, insertAt)}${snippet}${rawHtml.slice(insertAt)}`;
  }

  const htmlMatch = /<html(?:\s[^>]*)?>/i.exec(rawHtml);
  if (htmlMatch && htmlMatch.index !== undefined) {
    const insertAt = htmlMatch.index + htmlMatch[0].length;
    return `${rawHtml.slice(0, insertAt)}${snippet}${rawHtml.slice(insertAt)}`;
  }

  return `${snippet}${rawHtml}`;
}

export function prepareInteractiveHtmlSrcdoc(rawHtml: string): string {
  return injectIntoHtmlHead(rawHtml, SANDBOX_STORAGE_SHIM);
}

export function prepareInteractiveHtmlPreviewSrcdoc(rawHtml: string): string {
  return injectIntoHtmlHead(
    rawHtml,
    `${SANDBOX_STORAGE_SHIM}${SANDBOX_PREVIEW_SHIM}`
  );
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unit = 0;

  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }

  return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export type LibraryFileKind =
  | "pdf"
  | "html"
  | "image"
  | "audio"
  | "video"
  | "word"
  | "excel"
  | "powerpoint"
  | "archive"
  | "text"
  | "other";

export function getLibraryFileKind(
  material: Pick<LibraryMaterial, "mime_type" | "original_name">
): LibraryFileKind {
  const mime = material.mime_type.toLowerCase();
  const name = material.original_name.toLowerCase();

  if (mime.includes("pdf") || name.endsWith(".pdf")) return "pdf";
  if (mime.includes("html") || /\.(html?)$/.test(name)) return "html";
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/.test(name)) {
    return "image";
  }
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac)$/.test(name)) {
    return "audio";
  }
  if (mime.startsWith("video/") || /\.(mp4|webm|mov|avi|mkv)$/.test(name)) {
    return "video";
  }
  if (mime.includes("word") || /\.(docx?)$/.test(name)) return "word";
  if (
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    /\.(xlsx?|csv)$/.test(name)
  ) {
    return "excel";
  }
  if (
    mime.includes("powerpoint") ||
    mime.includes("presentation") ||
    /\.(pptx?)$/.test(name)
  ) {
    return "powerpoint";
  }
  if (
    mime.includes("zip") ||
    mime.includes("compressed") ||
    /\.(zip|rar|7z)$/.test(name)
  ) {
    return "archive";
  }
  if (mime.startsWith("text/") || name.endsWith(".txt")) return "text";

  return "other";
}

export function getLibraryFileIcon(kind: LibraryFileKind): string {
  switch (kind) {
    case "pdf":
      return "la la-file-pdf";
    case "html":
      return "la la-laptop-code";
    case "image":
      return "la la-file-image";
    case "audio":
      return "la la-file-audio";
    case "video":
      return "la la-file-video";
    case "word":
      return "la la-file-word";
    case "excel":
      return "la la-file-excel";
    case "powerpoint":
      return "la la-file-powerpoint";
    case "archive":
      return "la la-file-archive";
    case "text":
      return "la la-file-alt";
    default:
      return "la la-file";
  }
}

export function getLibraryFileLabel(kind: LibraryFileKind): string {
  switch (kind) {
    case "pdf":
      return "PDF";
    case "html":
      return "Interativo (HTML)";
    case "image":
      return "Imagem";
    case "audio":
      return "Áudio";
    case "video":
      return "Vídeo";
    case "word":
      return "Word";
    case "excel":
      return "Excel";
    case "powerpoint":
      return "PowerPoint";
    case "archive":
      return "Arquivo";
    case "text":
      return "Texto";
    default:
      return "Arquivo";
  }
}
