export type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type Paginated<T> = { items: T[]; pagination: Pagination };

export type Taxonomy = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  sortOrder?: number;
  publishedPostCount: number;
  totalPostCount?: number;
};

export type PostListItem = {
  id: number;
  title: string;
  slug: string;
  summary: string;
  coverUrl: string | null;
  status: 'draft' | 'published' | 'archived';
  isPinned: boolean;
  viewCount: number;
  publishedAt: string | null;
  updatedAt: string;
  createdAt: string;
  category: { id: number; name: string; slug: string } | null;
  tags: { id: number; name: string; slug: string }[];
};

export type PostDetail = {
  id: number;
  title: string;
  slug: string;
  summary: string;
  contentMd: string;
  coverUrl: string | null;
  viewCount: number;
  publishedAt: string | null;
  updatedAt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  category: { id: number; name: string; slug: string } | null;
  tags: { id: number; name: string; slug: string }[];
  author: { id: number; displayName: string; avatarUrl: string | null };
  prevPost: { title: string; slug: string } | null;
  nextPost: { title: string; slug: string } | null;
};

export type SiteSettings = {
  siteTitle: string;
  siteSubtitle: string | null;
  siteUrl: string;
  defaultSeoDescription: string | null;
  aboutContentMd: string | null;
  footerText: string | null;
  socialLinks: { name: string; url: string }[];
};

export type AdminPost = {
  id: number;
  title: string;
  slug: string;
  summary: string;
  contentMd: string;
  coverUrl: string | null;
  status: 'draft' | 'published' | 'archived';
  isPinned: boolean;
  viewCount: number;
  categoryId: number | null;
  category: { id: number; name: string; slug: string } | null;
  seoTitle: string | null;
  seoDescription: string | null;
  version: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tagIds: number[];
  tags: { id: number; name: string; slug: string }[];
};

export type ApiError = {
  statusCode: number;
  code: string;
  message: string;
  details: unknown;
};

export type CacheMeta = {
  revalidated?: boolean;
  cacheWarning?: string;
};

export type ArchivePost = {
  id: number;
  title: string;
  slug: string;
  publishedAt: string;
  monthDay: string;
  category: { id: number; name: string; slug: string } | null;
};

export type ArchivesResponse = {
  total: number;
  years: { year: number; count: number; posts: ArchivePost[] }[];
};

export type UploadResult = {
  url: string;
  size: number;
  mimeType: string;
};
