export type UseCase = 'Work' | 'Fun' | 'Active' | 'Lounge Wear';
// Free-form: the presets in PRESET_PATTERNS, plus any custom pattern the user adds.
export type Pattern = string;

export interface WardrobeItem {
  id: string;
  category: string;
  subCategory: string;
  useCases: UseCase[];
  brand?: string;
  color: string;
  pattern: Pattern;
  quantity: number;
  tags?: string[];
  createdAt: number;
}

export interface CategorySummary {
  name: string;
  total: number;
  subCategories: Record<string, number>;
}
