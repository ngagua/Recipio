import { IMAGE_LOADER, NgOptimizedImage } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { CountUpDirective } from '../../core/count-up.directive';
import { ingredientIcon } from '../../core/ingredient-icon';
import { LangService } from '../../core/lang.service';
import { formatQuantity } from '../../core/quantity';
import { RecipeService } from '../../core/recipe.service';
import { SavedService } from '../../core/saved.service';
import { UiState } from '../../core/ui-state.service';
import { CookMode } from './cook-mode';

@Component({
  selector: 'app-recipe',
  imports: [RouterLink, NgOptimizedImage, CookMode, CountUpDirective],
  templateUrl: './recipe.html',
  host: { class: 'block animate-page-in' },
})
export class RecipePage {
  readonly slug = input.required<string>();
  protected readonly recipes = inject(RecipeService);
  protected readonly lang = inject(LangService);
  private readonly ui = inject(UiState);
  protected readonly saved = inject(SavedService);
  protected readonly recipe = computed(() => this.recipes.bySlug(this.slug()));
  /** Where the back link goes: the category the reader came from if the recipe is filed there, otherwise its first. */
  protected readonly category = computed(() => {
    const categories = this.recipe()?.categories ?? [];
    const slug = categories.find((c) => c === this.ui.lastCategory()) ?? categories[0];
    return slug && this.recipes.category(slug);
  });
  /** Phones show one panel at a time; from md both are visible side by side. */
  protected readonly tab = signal<'ingredients' | 'method' | 'nutrition'>('ingredients');
  /** The list under the two headline tiles, in Mob's order; grams rounded like a label. */
  protected readonly nutritionRows = computed(() => {
    const n = this.recipe()?.nutrition;
    if (!n) return [];
    return (['fat', 'saturatedFat', 'carbs', 'sugars', 'fibre', 'sodium'] as const).map((key) => ({
      key,
      value: Math.round(n[key]),
      unit: key === 'sodium' ? ('mg' as const) : ('g' as const),
    }));
  });
  protected readonly servings = linkedSignal(() => this.recipe()?.servings ?? 4);
  /** Batch recipes start high, so the stepper allows up to double the stated servings. */
  protected readonly maxServings = computed(() => Math.max(12, (this.recipe()?.servings ?? 4) * 2));
  protected readonly ingredients = computed(() => {
    const r = this.recipe();
    if (!r) return [];
    const ratio = this.servings() / r.servings;
    // Icons are keyed on English ingredient names, whatever language the list is shown in.
    const english = this.recipes.bySlug(r.slug, 'en')?.ingredients ?? r.ingredients;
    return r.ingredients.map((i, n) => ({
      icon: ingredientIcon(english[n]?.name ?? i.name),
      qty: formatQuantity(i, ratio),
      name: i.name,
      group: i.group,
    }));
  });
  protected readonly cookOpen = signal(false);

  constructor() {
    const meta = inject(Meta);
    const imageUrl = inject(IMAGE_LOADER);
    effect(() => {
      const r = this.recipe();
      this.ui.barTitle.set(r?.title ?? '');
      this.ui.currentRecipe.set(r?.slug ?? null);
      if (!r) return;
      // Link previews (WhatsApp, Telegram, iMessage) read these from the prerendered HTML and need
      // an absolute image URL; the origin is the GitHub Pages host, the base href comes from the build.
      const image = new URL(imageUrl({ src: r.image, width: 1200 }), 'https://ngagua.github.io').href;
      meta.updateTag({ property: 'og:title', content: r.title });
      meta.updateTag({ property: 'og:description', content: r.blurb });
      meta.updateTag({ property: 'og:image', content: image });
      meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    });
    inject(DestroyRef).onDestroy(() => {
      this.ui.barTitle.set('');
      this.ui.currentRecipe.set(null);
    });
  }

  protected readonly round = Math.round;

  protected adjust(delta: number): void {
    this.servings.update((s) => Math.min(this.maxServings(), Math.max(1, s + delta)));
  }
}
