import { appI18nStub } from "./helpers/product-locale-stubs.ts";
import { translateMessage } from "../app/lib/i18n.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as vue from "vue";
import ts from "../api/node_modules/typescript/lib/typescript.js";
import * as maps from "../app/lib/food-maps.ts";
import * as history from "../app/lib/food-history.ts";
import * as presets from "../app/lib/food-quick-presets.ts";

function discovery(
  fetcher: (...args: any[]) => Promise<unknown>,
  browser?: unknown,
  waitForAccount = false,
) {
  function load(path: string): any {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    const code = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    const module = { exports: {} as any };
    new Function(
      "require",
      "module",
      "exports",
      "$fetch",
      "window",
      "navigator",
      code,
    )(
      (name: string) => {
        if (name === "~/composables/useAppI18n") return appI18nStub;
        if (name === "vue") return vue;
        if (name === "~/composables/useLanguage") return { useLanguage: () => ({ isKhmer: { value: true } }) };
        if (name === "~/lib/social-preview") return { withSocialLanguage: (address: string) => address };
        if (name === "~/lib/food-maps") return maps;
        if (name === "~/lib/food-history") return history;
        if (name === "~/lib/food-quick-presets") return presets;
        if (name === "~/composables/useFoodResults")
          return load("app/composables/useFoodResults.ts");
        throw new Error(`Unexpected Food dependency: ${name}`);
      },
      module,
      module.exports,
      fetcher,
      browser,
      (browser as { navigator?: unknown } | undefined)?.navigator || {},
    );
    return module.exports;
  }
  return load("app/composables/useFoodDiscovery.ts").useFoodDiscovery({
    waitForAccount,
  });
}

test("viewing a food idea's existing recipe fetches instructions without generating again", async () => {
  const calls: any[][] = [];
  const recipe = { id: "gemini-existing", steps: [{ step: 1, textKm: "ចម្អិន" }] };
  const state = discovery(async (...args) => { calls.push(args); return recipe; });
  await state.openSharedRecipe("33333333-3333-4333-8333-333333333333");
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/api/food/shared-recipes/33333333-3333-4333-8333-333333333333");
  assert.equal(state.selectedRecipe.value.id, "gemini-existing");
});

test("an old recipe response cannot replace a newer selection or reopen a closed detail", async () => {
  let finish!: (value: unknown) => void;
  const state = discovery(async () => new Promise(resolve => { finish = resolve; }));
  const pending = state.openSharedRecipe("saved-id");
  state.openRecipeDetail({ id: "newer" } as never);
  finish({ id: "old" });
  await pending;
  assert.equal(state.selectedRecipe.value.id, "newer");
  const closed = state.openSharedRecipe("saved-id");
  state.closeRecipeDetail();
  finish({ id: "old" });
  await closed;
  assert.equal(state.selectedRecipe.value, null);
});

test("an unavailable shared recipe shows a retryable error without starting AI generation", async () => {
  let calls = 0;
  const state = discovery(async () => { calls++; throw new Error("offline"); });
  await state.openSharedRecipe("saved-id");
  assert.equal(calls, 1);
  assert.equal(state.selectedRecipe.value, null);
  assert.ok(state.recipeDetailError.value);
  assert.equal(state.isSharedRecipeLoading.value, false);
});

test("district search reports Google quota errors without blaming GPS or filters", async () => {
  const state = discovery(async () => {
    throw { statusCode: 503, data: { data: { code: "FOOD_PLACES_RATE_LIMITED" } } };
  });
  state.onDistrictChange("tuol-kork");
  await state.getRecommendations();
  assert.equal(state.errorMessage.value, "products.food.errors.google_places_quota");
  assert.match(translateMessage("en", state.errorMessage.value), /Google Places/);
  assert.match(translateMessage("km", state.errorMessage.value), /Google Places/);
  assert.equal(state.selectedDistrictId.value, "tuol-kork");
  assert.equal(state.isLoading.value, false);
  await state.fetchRandomPick();
  assert.equal(state.errorMessage.value, "products.food.errors.google_places_quota");
  assert.match(translateMessage("en", state.errorMessage.value), /Google Places/);
  assert.match(translateMessage("km", state.errorMessage.value), /Google Places/);
});

test("a quota failure while loading more preserves restaurants and stops automatic pagination", async () => {
  let calls = 0;
  const state = discovery(async () => {
    calls++;
    if (calls > 1)
      throw { statusCode: 503, data: { data: { code: "FOOD_PLACES_RATE_LIMITED" } } };
    return {
      mode: "dine-out", dataSource: "google",
      places: [{ id: "google:existing-place" }], nextPageToken: "page-2",
    };
  });
  await state.getRecommendations();
  await state.loadMorePlaces();
  assert.equal(state.errorMessage.value, "products.food.errors.google_places_quota");
  assert.match(translateMessage("en", state.errorMessage.value), /Google Places/);
  assert.match(translateMessage("km", state.errorMessage.value), /Google Places/);
  assert.equal(state.places.value[0].id, "google:existing-place");
  assert.equal(state.paginationError.value, true);
  assert.equal(state.canAutoLoadMore.value, false);
  assert.equal(state.isLoadingMore.value, false);
  assert.equal(calls, 2);
});

test("the page can wait for initial account resolution before starting paid generation", async () => {
  let calls = 0;
  const state = discovery(
    async () => {
      calls++;
      return { mode: "dine-out", places: [], dataSource: "google" };
    },
    undefined,
    true,
  );
  await state.getRecommendations();
  await state.fetchRandomPick();
  assert.equal(calls, 0);
  state.setDiscoveryAccount(null);
  await state.getRecommendations();
  assert.equal(calls, 1);
});

test("Food AI picker posts all current criteria and GPS coordinates instead of the old meal-only random request", async () => {
  const calls: any[][] = [];
  const state = discovery(async (...args) => {
    calls.push(args);
    return { type: "place", selectionSource: "gemini", messageKm: "សាកល្បង" };
  });
  state.mode.value = "dine-out";
  state.mealTime.value = "dinner";
  state.occasion.value = "family";
  state.peopleCount.value = 4;
  state.totalBudget.value = 24;
  state.searchKeyword.value = " គុយទាវ ";
  state.userCoords.value = { lat: 11.55, lng: 104.92 };
  await state.fetchRandomPick();
  assert.equal(calls[0][0], "/api/food/pick");
  assert.equal(calls[0][1].method, "POST");
  assert.deepEqual(calls[0][1].body, {
    mode: "dine-out",
    mealTime: "dinner",
    occasion: "family",
    peopleCount: 4,
    totalBudget: 24,
    cuisine: "គុយទាវ",
    limit: 20,
    lat: 11.55,
    lng: 104.92,
  });
  assert.equal(state.randomSuggestion.value.selectionSource, "gemini");
});

test("Food AI picker passes the selected district for recipe mode and stops a duplicate paid request", async () => {
  let finish!: (value: unknown) => void;
  const calls: any[][] = [];
  const state = discovery((...args) => {
    calls.push(args);
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  state.mode.value = "cook-at-home";
  state.selectedDistrictId.value = "tuol-kork";
  const pending = state.fetchRandomPick();
  const duplicate = state.fetchRandomPick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].body.mode, "cook-at-home");
  assert.equal(calls[0][1].body.district, "tuol-kork");
  finish({ type: "dish", messageKm: "ម្ហូប" });
  await Promise.all([pending, duplicate]);
  assert.equal(state.isRandomLoading.value, false);
});

test("Food AI failure clears the previous pick and shows an error without fabricating a recipe", async () => {
  const state = discovery(async () => {
    throw new Error("Provider unavailable");
  });
  state.randomSuggestion.value = { type: "dish", messageKm: "Old choice" };
  await state.fetchRandomPick();
  assert.equal(state.randomSuggestion.value, null);
  assert.ok(state.errorMessage.value);
  assert.equal(state.isRandomLoading.value, false);
});

test("catalog actions use Google/Gemini with the chosen dish and retain dietary constraints", async () => {
  const calls: any[][] = [];
  const state = discovery(async (...args) => { calls.push(args); return { mode: "cook-at-home", places: [], recipes: [], dataSource: "gemini" }; });
  state.filters.value = { foodTypes: ["beer"], restaurantTypes: ["pub-and-restaurant"], mealWindow: "dinner-7-10-pm", dietary: ["allergies"], city: "siem-reap" };
  state.allergies.value = "peanuts";
  await state.selectCatalogFood({ nameKm: "គុយទាវ", mealTimes: ["breakfast"] }, "cook-at-home");
  const body = calls[0][1].body;
  assert.equal(calls[0][0], "/api/food/recommend");
  assert.equal(body.cuisine, "គុយទាវ");
  assert.equal(body.mode, "cook-at-home");
  assert.equal(body.limit, 1);
  assert.equal(body.mealTime, "breakfast");
  assert.equal(body.filters.foodTypes, undefined);
  assert.equal(body.filters.restaurantTypes, undefined);
  assert.equal(body.filters.city, "siem-reap");
  assert.equal(body.allergies, "peanuts");
});

test("Cook at Home requests one complete recipe at a time to reduce inference latency", async () => {
  const calls: any[][] = [];
  const state = discovery(async (...args) => {
    calls.push(args);
    return {
      mode: "cook-at-home",
      places: [],
      recipes: [],
      dataSource: "gemini",
    };
  });
  state.mode.value = "cook-at-home";
  await state.getRecommendations();
  assert.equal(calls[0][1].body.limit, 1);
  assert.equal(calls[0][1].retry, 0);
});

test("quick presets fill editable criteria without triggering hidden paid requests", () => {
  let calls = 0;
  const state = discovery(async () => {
    calls++;
    return {};
  });
  state.filters.value = { dietary: ["allergies"], city: "siem-reap" };
  state.minimumRating.value = 4.5;
  state.allergies.value = "peanuts";
  state.selectQuickPreset("solo-lunch");
  assert.equal(state.peopleCount.value, 1);
  assert.equal(state.activeQuickPreset.value, "solo-lunch");
  assert.equal(state.filters.value.city, "siem-reap");
  assert.equal(state.allergies.value, "peanuts");
  assert.equal(calls, 0);
  assert.equal(state.minimumRating.value, 0);
  state.peopleCount.value = 2;
  assert.equal(state.activeQuickPreset.value, null);
});

test("an account switch clears private recipe/modals and rejects a late generation from the old account", async () => {
  let finish!: (value: unknown) => void;
  const state = discovery(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  state.setDiscoveryAccount("account-a");
  state.mode.value = "cook-at-home";
  const pending = state.getRecommendations();
  state.selectedRecipe.value = { id: "private-open" };
  state.allergies.value = "private allergy";
  state.setDiscoveryAccount("account-b");
  assert.equal(state.selectedRecipe.value, null);
  assert.equal(state.allergies.value, "");
  finish({
    mode: "cook-at-home",
    places: [],
    recipes: [
      {
        id: "private-a",
        nameKm: "សម្ល",
        nameEn: "Private A",
        savedRecipeId: "saved-a",
      },
    ],
    dataSource: "gemini",
  });
  await pending;
  assert.equal(state.recipes.value.length, 0);
  assert.equal(state.randomSuggestion.value, null);
});

test("mobile GPS can select the current location without submitting unfinished choices", () => {
  let success!: (value: unknown) => void;
  let calls = 0;
  const state = discovery(async () => { calls++; return {}; }, {
    navigator: { geolocation: { getCurrentPosition: (done: typeof success) => { success = done; } } },
  });
  state.requestGeolocation({ refresh: false });
  success({ coords: { latitude: 11.55, longitude: 104.92 } });
  assert.deepEqual(state.userCoords.value, { lat: 11.55, lng: 104.92 });
  assert.equal(state.isLocating.value, false);
  assert.equal(calls, 0);
});

test("a GPS response after opening Cook at Home updates location without creating a recipe", () => {
  let success!: (value: unknown) => void;
  let calls = 0;
  const state = discovery(async () => { calls++; return {}; }, {
    navigator: { geolocation: { getCurrentPosition: (done: typeof success) => { success = done; } } },
  });
  state.requestGeolocation();
  state.mode.value = "cook-at-home";
  success({ coords: { latitude: 11.55, longitude: 104.92 } });
  assert.deepEqual(state.userCoords.value, { lat: 11.55, lng: 104.92 });
  assert.equal(calls, 0);
});

test("a district picked during GPS lookup wins over the late GPS callback", () => {
  let success!: (value: unknown) => void;
  const state = discovery(async () => ({}), {
    navigator: { geolocation: { getCurrentPosition: (done: typeof success) => { success = done; } } },
  });
  state.requestGeolocation({ refresh: false });
  state.onDistrictChange("tuol-kork");
  success({ coords: { latitude: 11.55, longitude: 104.92 } });
  assert.equal(state.selectedDistrictId.value, "tuol-kork");
  assert.equal(state.userCoords.value, null);
  assert.equal(state.isLocating.value, false);
});

test("denied GPS can be replaced by an explicit district without leaving a GPS-only filter behind", async () => {
  let deny!: (value: unknown) => void;
  const calls: any[][] = [];
  const state = discovery(async (...args) => {
    calls.push(args);
    return { mode: "dine-out", dataSource: "google", places: [{ id: "restaurant-in-district" }] };
  }, { navigator: { geolocation: { getCurrentPosition: (_: unknown, fail: typeof deny) => { deny = fail; } } } });
  state.filters.value = { locationDiscovery: "near-me", dietary: ["vegan"], city: "siem-reap", area: "riverside" };
  state.locationQuery.value = "old address";
  state.routeOrigin.value = "old origin";
  state.routeDestination.value = "old destination";
  state.requestGeolocation();
  deny({ code: 1, PERMISSION_DENIED: 1 });
  assert.equal(state.isLocating.value, false);
  assert.equal(state.locationError.value, true);
  assert.ok(state.errorMessage.value);
  assert.equal(calls.length, 0);
  state.onDistrictChange("tuol-kork");
  assert.equal(state.errorMessage.value, null);
  assert.equal(state.locationError.value, false);
  assert.deepEqual(state.filters.value, { dietary: ["vegan"] });
  assert.equal(state.locationQuery.value, "");
  assert.equal(state.routeOrigin.value, "");
  assert.equal(state.routeDestination.value, "");
  await state.getRecommendations();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].body.district, "tuol-kork");
  assert.equal(calls[0][1].body.lat, undefined);
  assert.equal(calls[0][1].body.filters.locationDiscovery, undefined);
  assert.equal(state.selectedPlace.value.id, "restaurant-in-district");
});

test("manual district selection retains a distance preference without generating a recipe", () => {
  let calls = 0;
  const state = discovery(async () => { calls++; return {}; });
  state.mode.value = "cook-at-home";
  state.filters.value = { locationDiscovery: "within-1-km", dietary: ["halal"] };
  state.onDistrictChange("bkk");
  assert.deepEqual(state.filters.value, { locationDiscovery: "within-1-km", dietary: ["halal"] });
  assert.equal(calls, 0);
});

test("denied permission clears stale GPS coordinates and does not claim the old position is current", () => {
  let deny!: (value: unknown) => void;
  const state = discovery(async () => ({}), { navigator: { geolocation: {
    getCurrentPosition: (_: unknown, fail: typeof deny) => { deny = fail; },
  } } });
  state.userCoords.value = { lat: 11.55, lng: 104.92 };
  state.selectedDistrictId.value = "";
  state.locationLabel.value = "ទីតាំងបច្ចុប្បន្នរបស់អ្នក (GPS)";
  state.requestGeolocation();
  deny({ code: 1, PERMISSION_DENIED: 1 });
  assert.equal(state.userCoords.value, null);
  assert.equal(state.locationError.value, true);
  assert.notEqual(state.locationLabel.value, "ទីតាំងបច្ចុប្បន្នរបស់អ្នក (GPS)");
});

test("an old account's GPS callback cannot restore private coordinates or trigger discovery for the next account", () => {
  const requests: Array<{
    success: (value: unknown) => void;
    failure: (value: unknown) => void;
  }> = [];
  let calls = 0;
  const state = discovery(
    async () => {
      calls++;
      return { mode: "dine-out", places: [], dataSource: "google" };
    },
    {
      navigator: {
        geolocation: {
          getCurrentPosition: (
            success: (value: unknown) => void,
            failure: (value: unknown) => void,
          ) => requests.push({ success, failure }),
        },
      },
    },
  );
  state.setDiscoveryAccount("account-a");
  state.requestGeolocation();
  state.setDiscoveryAccount("account-b");
  assert.equal(state.isLocating.value, false);
  state.requestGeolocation();
  requests[0].success({ coords: { latitude: 11.55, longitude: 104.92 } });
  requests[0].failure({ code: 1, PERMISSION_DENIED: 1 });
  assert.equal(state.userCoords.value, null);
  assert.equal(state.errorMessage.value, null);
  assert.equal(state.isLocating.value, true);
  assert.equal(calls, 0);
  requests[1].success({ coords: { latitude: 13.36, longitude: 103.86 } });
  assert.equal(state.userCoords.value.lat, 13.36);
  assert.equal(calls, 1);
});

test("recent recipe names are scoped to an account and survive reloads for that same account", async () => {
  const saved = new Map<string, string>();
  const browser = {
    sessionStorage: {
      getItem: (key: string) => saved.get(key) || null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  };
  const calls: any[][] = [];
  const fetcher = async (...args: any[]) => {
    calls.push(args);
    return {
      mode: "cook-at-home",
      places: [],
      recipes: [{ id: "recipe-a", nameKm: "សម្ល", nameEn: "Soup" }],
      dataSource: "gemini",
    };
  };
  const state = discovery(fetcher, browser);
  state.setDiscoveryAccount("account-a");
  state.mode.value = "cook-at-home";
  await state.getRecommendations();
  state.setDiscoveryAccount("account-b");
  await state.getRecommendations();
  assert.equal(calls[1][1].body.recentRecipeNames, undefined);
  const reload = discovery(fetcher, browser);
  reload.setDiscoveryAccount("account-a");
  await reload.getRecommendations();
  assert.deepEqual(calls[2][1].body.recentRecipeNames, ["សម្ល", "Soup"]);
});

test("shown places and generated recipes are excluded on later suggestions and across session reloads", async () => {
  const saved = new Map<string, string>();
  const browser = {
    sessionStorage: {
      getItem: (key: string) => saved.get(key) || null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  };
  const calls: any[][] = [];
  const state = discovery(async (...args) => {
    calls.push(args);
    return {
      mode: "dine-out",
      dataSource: "google",
      places: [{ id: "google:one", name: "First" }],
      recipes: [{ id: "gemini-one", nameKm: "សម្ល", nameEn: "Soup" }],
    };
  }, browser);
  await state.getRecommendations();
  await state.getRecommendations();
  assert.deepEqual(calls[1][1].body.excludePlaceIds, ["google:one"]);
  assert.deepEqual(calls[1][1].body.recentRecipeNames, ["សម្ល", "Soup"]);
  assert.equal(state.places.value.length, 0);
  assert.equal(state.recipes.value.length, 0);
  const reloaded = discovery(async (...args) => {
    calls.push(args);
    return { mode: "dine-out", places: [], dataSource: "google" };
  }, browser);
  await reloaded.getRecommendations();
  assert.deepEqual(calls.at(-1)[1].body.excludePlaceIds, ["google:one"]);
  assert.equal(JSON.stringify([...saved.values()]).includes("district"), false);
});

test("load more appends unique places with the saved cursor, center and filters, and ignores duplicate in-flight requests", async () => {
  const calls: any[][] = [];
  let finish!: (value: unknown) => void;
  const state = discovery((...args) => {
    calls.push(args);
    return calls.length === 1
      ? Promise.resolve({
          mode: "dine-out",
          dataSource: "google",
          places: [{ id: "one" }],
          nextPageToken: "second",
          searchCenter: { lat: 13.36, lng: 103.86 },
        })
      : new Promise((resolve) => {
          finish = resolve;
        });
  });
  state.filters.value = {
    foodTypes: ["kuy-teav"],
    restaurantTypes: ["street-food-stall"],
  };
  await state.getRecommendations();
  assert.equal(state.hasMorePlaces.value, true);
  const pending = state.loadMorePlaces();
  await state.loadMorePlaces();
  assert.equal(calls.length, 2);
  assert.equal(calls[1][1].body.pageToken, "second");
  assert.equal(calls[1][1].body.searchLat, 13.36);
  assert.deepEqual(calls[1][1].body.filters, {
    foodTypes: ["kuy-teav"],
    restaurantTypes: ["street-food-stall"],
  });
  finish({
    mode: "dine-out",
    dataSource: "google",
    places: [{ id: "one" }, { id: "two" }, { id: "two" }],
    nextPageToken: "second",
  });
  await pending;
  assert.deepEqual(
    state.places.value.map((place: any) => place.id),
    ["one", "two"],
  );
  assert.equal(state.hasMorePlaces.value, false);
});

test("a failed next page keeps results and disables automatic retry, while changed filters cannot reuse its cursor", async () => {
  let calls = 0;
  const state = discovery(async () => {
    calls++;
    if (calls > 1) throw new Error("offline");
    return {
      mode: "dine-out",
      dataSource: "google",
      places: [{ id: "one" }],
      nextPageToken: "second",
    };
  });
  await state.getRecommendations();
  await state.loadMorePlaces();
  assert.equal(state.canAutoLoadMore.value, false);
  assert.equal(state.places.value.length, 1);
  state.filters.value = { who: "family" };
  await state.loadMorePlaces();
  assert.equal(calls, 2);
});

test("history reset explicitly permits old choices again and storage failure does not break discovery", async () => {
  const calls: any[][] = [];
  const state = discovery(
    async (...args) => {
      calls.push(args);
      return {
        mode: "dine-out",
        places: [{ id: "one" }],
        dataSource: "google",
      };
    },
    {
      get sessionStorage() {
        throw new Error("unavailable");
      },
    },
  );
  await state.getRecommendations();
  state.clearSuggestionHistory();
  await state.getRecommendations();
  assert.equal(calls[1][1].body.excludePlaceIds, undefined);
  assert.equal(state.places.value.length, 1);
});

test("a new search with the same page token restores paging after criteria change", async () => {
  const state = discovery(async () => ({
    mode: "dine-out",
    places: [],
    dataSource: "google",
    nextPageToken: "same",
  }));
  await state.getRecommendations();
  assert.equal(state.hasMorePlaces.value, true);
  state.filters.value = { who: "family" };
  assert.equal(state.hasMorePlaces.value, false);
  await state.getRecommendations();
  assert.equal(state.hasMorePlaces.value, true);
});

test("a mode change queued during recipe generation restores restaurant results and the map selection", async () => {
  let finish!: (value: unknown) => void;
  const calls: any[][] = [];
  const state = discovery((...args) => {
    calls.push(args);
    if (calls.length === 1)
      return new Promise((resolve) => {
        finish = resolve;
      });
    return Promise.resolve({
      mode: "dine-out",
      dataSource: "google",
      places: [
        {
          id: "google:restaurant",
          name: "Restaurant",
          lat: 11.55,
          lng: 104.92,
        },
      ],
    });
  });
  state.mode.value = "cook-at-home";
  const original = state.getRecommendations();
  assert.equal(state.isRecipeLoading.value, true);
  state.mode.value = "dine-out";
  await state.getRecommendations();
  assert.equal(calls.length, 1, "the current request is not duplicated");
  finish({
    mode: "cook-at-home",
    dataSource: "gemini",
    places: [],
    recipes: [],
  });
  await original;
  await vue.nextTick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1][1].body.mode, "dine-out");
  assert.equal(state.places.value[0].id, "google:restaurant");
  assert.equal(state.selectedPlace.value.id, "google:restaurant");
  assert.equal(state.isRecipeLoading.value, false);
});

test("opening Cook at Home cannot turn a queued restaurant refresh into paid recipe generation", async () => {
  let finish!: (value: unknown) => void;
  const calls: any[][] = [];
  const state = discovery((...args) => {
    calls.push(args);
    return new Promise(resolve => { finish = resolve; });
  });
  const pending = state.getRecommendations();
  state.searchKeyword.value = "rice";
  await state.getRecommendations();
  state.mode.value = "cook-at-home";
  assert.equal(state.isRecipeLoading.value, false, "an active restaurant search is not recipe generation");
  finish({ mode: "dine-out", dataSource: "google", places: [] });
  await pending;
  await vue.nextTick();
  assert.equal(calls.length, 1, "the stale queued request must not generate a recipe");
});

test("the first page deduplicates place IDs and budget summaries respect type and ranges", async () => {
  const state = discovery(async () => ({
    mode: "dine-out",
    places: [{ id: "one" }, { id: "one" }],
    dataSource: "google",
  }));
  await state.getRecommendations();
  assert.equal(state.places.value.length, 1);
  state.filters.value = { budgetType: "per-person" };
  assert.equal(state.budgetPerPerson.value, 10);
  state.filters.value = { budgetRange: "affordable-5-10" };
  assert.equal(state.budgetPerPerson.value, 10);
  state.filters.value = { budgetRange: "fine-dining-100" };
  assert.equal(state.budgetPerPerson.value, null);
  state.filters.value = { budgetType: "flexible-no-fixed-budget" };
  assert.equal(state.budgetPerPerson.value, null);
});
