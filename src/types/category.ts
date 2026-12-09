/** studyhall-service CategoryResponse (GET /api/categories: active ones, in the admin's display order). */
export interface Category {
  id: number;
  name: string;
  /** Admin-uploaded icon; a built-in icon matched to the name is shown when missing or broken. */
  iconUrl: string | null;
  /** Live halls tagged into it. */
  hallCount: number;
}
