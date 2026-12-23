import { createFileRoute, Link } from "@tanstack/react-router";
import { User, Star, Info } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatTND } from "@/lib/money";
import { TndEquivalents } from "@/components/TndEquivalents";
import { ProductPreview } from "@/components/ProductPreview";
import { getTopRatedStores } from "@/lib/public-data.functions";
import { Menu, X } from "lucide-react";
import { PRODUCT_CATEGORIES, getProductTypeLabel, getSubcategoryLabel } from "@/lib/product-categories";
import { BrandLogo } from "@/components/BrandLogo";
import heroBanner from "@/assets/file_000000003c0c820aa59c5424ea270ade.png";
import { LANGS, dict, useLang } from "@/lib/i18n";
import { localizedProductText } from "@/lib/product-translations";
import { HeaderCartLink } from "@/components/HeaderCartLink";
import { ProductDescription } from "@/components/ProductDescription";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Algorea Bazaar — Ressources numériques créatives" },
      {
        name: "description",
        content:
          "Algorea Bazaar : boutique de produits numériques éducatifs et créatifs, en français, arabe et anglais.",
      },
      { property: "og:title", content: "Algorea Bazaar — Ressources numériques créatives" },
      {
        property: "og:description",
        content: "Produits numériques éducatifs et créatifs multilingues.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const { session } = useSession();
  type HomeProduct = {
    id: string;
    name: string;
    name_translations: unknown;
    product_type: string;
    product_subcategory: string | null;
    price_millimes: number;
    sale_price_millimes: number | null;
    image_path: string | null;
    store_id: string | null;
    store: { name: string; slug: string };
  };

  const myStoreQuery = useQuery({
    queryKey: ["homepage-my-store", session?.user.id],
    enabled: !!session?.user.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stores")
        .select("id,name,slug,banner_path")
        .eq("owner_id", session!.user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const myStoreProductsQuery = useQuery({
    queryKey: ["homepage-my-store-products", myStoreQuery.data?.id],
    enabled: !!myStoreQuery.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id,name,name_translations,product_type,product_subcategory,price_millimes,sale_price_millimes,image_path,store_id")
        .eq("store_id", myStoreQuery.data!.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return (data ?? []) as Omit<HomeProduct, "store">[];
    },
  });

  const myStoreBannerUrl = myStoreQuery.data?.banner_path
    ? supabase.storage.from("store-assets").getPublicUrl(myStoreQuery.data.banner_path).data.publicUrl
    : null;

  const topRatedStoresQuery = useQuery({
    queryKey: ["homepage-top-rated-stores"],
    queryFn: () => getTopRatedStores(),
  });
  const topRatedScrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if ((topRatedStoresQuery.data?.length ?? 0) < 2) return;
    const timer = window.setInterval(() => {
      const element = topRatedScrollerRef.current;
      if (!element) return;
      const next = element.scrollLeft + Math.max(220, element.clientWidth * 0.72);
      if (next + element.clientWidth >= element.scrollWidth - 12) {
        element.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        element.scrollTo({ left: next, behavior: "smooth" });
      }
    }, 3500);
    return () => window.clearInterval(timer);
  }, [topRatedStoresQuery.data?.length]);

  const latestProductsQuery = useQuery({
    queryKey: ["homepage-latest-products"],
    queryFn: async () => {
      const { data: products, error } = await supabase
        .from("products")
        .select("id,name,name_translations,product_type,product_subcategory,price_millimes,sale_price_millimes,image_path,store_id")
        .eq("is_active", true)
        .not("store_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      const storeIds = [
        ...new Set(
          (products ?? []).map((product) => product.store_id).filter((id): id is string => !!id),
        ),
      ];
      if (!storeIds.length) return [] as HomeProduct[];
      const { data: stores, error: storesError } = await supabase
        .from("stores")
        .select("id,name,slug")
        .in("id", storeIds)
        .eq("status", "active");
      if (storesError) throw storesError;
      const storeMap = new Map((stores ?? []).map((store) => [store.id, store]));
      return (products ?? [])
        .filter((product) => !!product.store_id && storeMap.has(product.store_id))
        .map((product) => ({
          ...product,
          store: storeMap.get(product.store_id!)!,
        })) as HomeProduct[];
    },
  });

  function renderProductCard(
    product: Omit<HomeProduct, "store"> | HomeProduct,
    storeName: string,
    storeSlug: string,
  ) {
    return (
      <article key={product.id} className="overflow-hidden rounded-xl border border-border bg-card">
        <Link to="/products/$id" params={{ id: product.id }} className="block">
          <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-cream-light p-5">
            <ProductPreview
              path={product.image_path}
              alt={localizedProductText(product.name, product.name_translations, lang)}
              className="h-full w-full object-cover"
            />
          </div>
        </Link>
        <div className="space-y-2 p-4">
          <p className="text-xs text-muted-foreground">
            {getProductTypeLabel(product.product_type, lang, t.marketplace as unknown as Record<string, string>)}
            {getSubcategoryLabel(product.product_type, product.product_subcategory, lang) ? " · " + getSubcategoryLabel(product.product_type, product.product_subcategory, lang) : ""}
          </p>
          <Link
            to="/products/$id"
            params={{ id: product.id }}
            className="block font-bold hover:text-coral"
          >
            {localizedProductText(product.name, product.name_translations, lang)}
          </Link>
          <p className="mt-2 flex flex-wrap items-center gap-2 font-bold">
            {product.sale_price_millimes ? <><span className="text-xs font-bold text-red-600">PROMO</span><span className="text-sm text-muted-foreground line-through">{formatTND(product.price_millimes)}</span><span className="text-red-600">{formatTND(product.sale_price_millimes)}</span><TndEquivalents millimes={product.sale_price_millimes} locale={lang === "ar" ? "ar-TN" : lang === "en" ? "en-GB" : "fr-FR"} /></> : <>{formatTND(product.price_millimes)}<TndEquivalents millimes={product.price_millimes} locale={lang === "ar" ? "ar-TN" : lang === "en" ? "en-GB" : "fr-FR"} /></>}
          </p>
          <Link
            to="/stores/$slug"
            params={{ slug: storeSlug }}
            className="text-sm font-semibold text-coral hover:underline"
          >
            {storeName}
          </Link>
        </div>
      </article>
    );
  }
  const accountLabel = session ? t.auth.account : t.auth.signIn;
  const betaNotice = {
    fr: {
      title: "Version bêta",
      text: "Vous pouvez vous inscrire gratuitement, ouvrir votre boutique et présenter vos produits numériques. Le paiement n’est pas encore activé ; nous vous informerons dès sa mise en service.",
    },
    ar: {
      title: "المنصة في نسختها التجريبية",
      text: "يمكنكم التسجيل مجاناً، وفتح متاجركم وعرض منتجاتكم الرقمية. خدمة الدفع غير مفعّلة حالياً، وسنُعلمكم فور تفعيلها.",
    },
    en: {
      title: "Beta version",
      text: "You can register for free, open your store, and list your digital products. Payments are not enabled yet; we will notify you as soon as they become available.",
    },
  }[lang];
  const links = [
    ["#home", t.nav.home],
    ["/catalog", t.marketplace.catalog],
    ["/seller", t.marketplace.sellerArea],
    ["#products", t.nav.products],
    ["#about", t.nav.about],
    ["#contact", t.nav.contact],
  ] as const;

  const switcher = (
    <div
      className="flex shrink-0 rounded-full border border-border bg-card p-1"
      role="group"
      aria-label="Language"
    >
      {LANGS.map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          lang={l}
          className={`rounded-full px-2 py-1 text-xs font-bold uppercase transition-colors sm:px-3 ${
            lang === l ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
          }`}
          title={dict[l].langName}
        >
          {l}
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen">
        <section id="home" className="bg-cream-light">
          <div
            role="status"
            dir={lang === "ar" ? "rtl" : "ltr"}
            className="border-b border-coral/20 bg-[#FFF0E8] px-4 py-3 text-start"
          >
            <div className="mx-auto flex max-w-6xl items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-coral" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-petrol">{betaNotice.title}</p>
                <p className="mt-1 text-sm leading-6 text-foreground">{betaNotice.text}</p>
              </div>
            </div>
          </div>
          {/* Show the complete banner image first, followed by the translated headline and actions. */}
          <div className="relative">
            <img src={heroBanner} alt="" aria-hidden="true" className="block w-full" />
          </div>
          <div dir="ltr" className="flex w-full min-w-0 items-center gap-2 px-2 py-3 sm:gap-3 sm:px-4">
            <a href="#home" aria-label="Algorea Bazaar" className="flex h-12 w-20 shrink-0 md:h-14 md:w-36">
              <BrandLogo slotLabel={t.logoSlot} className="h-full w-full" />
            </a>
            <HeaderCartLink lang={lang} />
            <Link
              to={session ? "/account" : "/auth"}
              aria-label={accountLabel}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card p-2 hover:text-coral"
            >
              <User className="h-5 w-5" />
            </Link>
            <button
              className="shrink-0 rounded-md border border-border bg-card p-2 md:hidden"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-label={t.menu}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="ml-auto">{switcher}</div>
          </div>
          {open && (
            <nav className="border-t border-border bg-background px-4 py-3 md:hidden">
              {links.map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  className="block py-3 font-medium"
                >
                  {label}
                </a>
              ))}
            </nav>
          )}
          <div dir={lang === "ar" ? "rtl" : "ltr"} className="mx-auto max-w-6xl px-4 py-7 text-start md:py-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
              {t.heroKicker}
            </p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight lg:text-5xl">
              {t.heroTitle}
            </h1>
            <p className="mt-4 max-w-3xl text-muted-foreground lg:mt-5 lg:text-lg">{t.heroText}</p>
            <div className="mt-6 flex flex-wrap gap-3 lg:mt-8">
              {!session && (
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#687442] px-7 py-3 font-bold text-white shadow-lg shadow-[#687442]/25 ring-1 ring-[#687442]/20 transition-all hover:-translate-y-0.5 hover:bg-[#566236] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#687442] focus-visible:ring-offset-2"
                >
                  {t.auth.signUp}
                </Link>
              )}
              <Link
                to="/catalog"
                className="inline-flex rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground shadow-soft transition-transform hover:-translate-y-0.5"
              >
                {t.marketplace.viewCatalog}
              </Link>
              <Link
                to="/seller"
                className="inline-flex rounded-full border-2 border-petrol px-6 py-3 font-semibold text-petrol transition-colors hover:bg-petrol hover:text-cream"
              >
                {t.marketplace.startSelling}
              </Link>
            </div>
          </div>
        </section>

      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:h-20">
          <nav className="hidden items-center gap-7 md:flex">
            {links.map(([href, label]) => (
              <a key={href} href={href} className="text-sm font-medium hover:text-coral">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {session && (
              <Link
                to="/orders"
                className="hidden text-sm font-semibold text-coral hover:underline lg:inline"
              >
                {t.marketplace.myOrders}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main>


        <section
          id="my-store-products"
          aria-labelledby="my-store-products-title"
          className="bg-background"
        >
          <div className="mx-auto max-w-6xl px-4 py-10">
            {myStoreBannerUrl && (
              <img
                src={myStoreBannerUrl}
                alt={myStoreQuery.data?.name ?? "Store banner"}
                className="mb-6 max-h-56 w-full rounded-2xl border border-border object-cover sm:max-h-72"
              />
            )}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2
                id="my-store-products-title"
                className="text-xl font-bold text-petrol md:text-2xl"
              >
                {t.marketplace.myLatestProducts}
              </h2>
              {myStoreQuery.data && (
                <Link
                  to="/stores/$slug"
                  params={{ slug: myStoreQuery.data.slug }}
                  className="text-sm font-semibold text-coral hover:underline"
                >
                  {t.marketplace.viewStore}
                </Link>
              )}
            </div>
            {!session ? (
              <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                {t.marketplace.signInForMyStore}
              </p>
            ) : myStoreQuery.isPending ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t.marketplace.loading}
              </p>
            ) : myStoreQuery.isError ? (
              <p role="alert" className="py-6 text-center text-sm text-muted-foreground">
                {t.marketplace.error}
              </p>
            ) : !myStoreQuery.data ? (
              <div className="rounded-xl border border-border bg-card p-5 text-center">
                <p className="text-sm text-muted-foreground">{t.marketplace.noStore}</p>
                <Link
                  to="/seller"
                  className="mt-3 inline-flex rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground"
                >
                  {t.marketplace.createStore}
                </Link>
              </div>
            ) : myStoreProductsQuery.isPending ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t.marketplace.loading}
              </p>
            ) : myStoreProductsQuery.isError ? (
              <p role="alert" className="py-6 text-center text-sm text-muted-foreground">
                {t.marketplace.error}
              </p>
            ) : !myStoreProductsQuery.data?.length ? (
              <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                {t.marketplace.noRecentProducts}
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {myStoreProductsQuery.data.map((product) =>
                  renderProductCard(product, myStoreQuery.data!.name, myStoreQuery.data!.slug),
                )}
              </div>
            )}
          </div>
        </section>

        <section
          id="latest-products"
          aria-labelledby="latest-products-title"
          className="bg-cream-light"
        >
          <div className="mx-auto max-w-6xl px-4 py-10">
            <h2
              id="latest-products-title"
              className="mb-6 text-xl font-bold text-petrol md:text-2xl"
            >
              {t.marketplace.latestMarketplaceProducts}
            </h2>
            {latestProductsQuery.isPending ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t.marketplace.loading}
              </p>
            ) : latestProductsQuery.isError ? (
              <p role="alert" className="py-6 text-center text-sm text-muted-foreground">
                {t.marketplace.error}
              </p>
            ) : !latestProductsQuery.data?.length ? (
              <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                {t.marketplace.noRecentProducts}
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {latestProductsQuery.data.map((product) =>
                  renderProductCard(product, product.store.name, product.store.slug),
                )}
              </div>
            )}
          </div>
        </section>

        <section
          id="top-rated-sellers"
          aria-labelledby="top-rated-sellers-title"
          className="bg-background"
        >
          <div className="mx-auto max-w-6xl px-4 py-10">
            <h2
              id="top-rated-sellers-title"
              className="mb-6 text-xl font-bold text-petrol md:text-2xl"
            >
              {t.marketplace.topRatedSellers}
            </h2>
            {topRatedStoresQuery.isPending ? (
              <p className="py-5 text-center text-sm text-muted-foreground">{t.marketplace.loading}</p>
            ) : topRatedStoresQuery.isError ? (
              <p role="alert" className="py-5 text-center text-sm text-muted-foreground">{t.marketplace.error}</p>
            ) : !topRatedStoresQuery.data?.length ? (
              <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                {t.marketplace.verifiedPurchaseRating}
              </p>
            ) : (
              <div
                ref={topRatedScrollerRef}
                dir="ltr"
                className="flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-4"
                aria-label={t.marketplace.topRatedSellers}
              >
                {topRatedStoresQuery.data.map((store, index) => {
                  const imagePath = store.logo_path ?? store.avatar_path;
                  const imageUrl = imagePath
                    ? supabase.storage.from("store-assets").getPublicUrl(imagePath).data.publicUrl
                    : null;
                  return (
                    <Link
                      key={store.store_id}
                      to="/stores/$slug"
                      params={{ slug: store.store_slug }}
                      className="w-56 flex-none snap-start rounded-2xl border border-border bg-card p-4 text-center transition hover:-translate-y-1 hover:shadow-md"
                    >
                      <span className="mb-3 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-cream-light px-2 text-xs font-bold text-petrol">
                        #{index + 1}
                      </span>
                      <div className="mx-auto flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-border bg-cream-light text-xl font-bold text-petrol">
                        {imageUrl ? (
                          <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          store.store_name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <p className="mt-3 truncate font-bold text-petrol">{store.store_name}</p>
                      <div className="mt-2 flex items-center justify-center gap-1 text-amber-500">
                        {Array.from({ length: 5 }, (_, starIndex) => (
                          <Star
                            key={starIndex}
                            className="h-4 w-4"
                            fill={starIndex < Math.round(store.average_rating) ? "currentColor" : "none"}
                          />
                        ))}
                        <span className="ms-1 text-sm font-bold text-foreground">
                          {Number(store.average_rating).toFixed(1)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {store.rating_count} {t.marketplace.ratingCount}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="cats" className="bg-background">
          <div className="mx-auto max-w-6xl px-4 py-10">
            <h2 id="cats" className="mb-5 text-center text-xl font-bold text-petrol">
              {t.marketplace.browseCategories}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
              {PRODUCT_CATEGORIES.map((category) => {
                const Icon = category.icon;
                return (
                  <Link
                    key={category.id}
                    to="/catalog"
                    search={{ type: category.id }}
                    className="group overflow-hidden rounded-2xl border border-border bg-card text-start transition duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
                  >
                    <div className="relative aspect-[16/9] overflow-hidden bg-cream-light">
                      <img src={category.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                      <span className={`absolute bottom-3 end-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/70 bg-gradient-to-br shadow-sm ${category.color}`}>
                        <Icon className="h-6 w-6" aria-hidden />
                      </span>
                    </div>
                    <span className="block min-h-16 px-3 py-3 text-sm font-bold leading-6 text-petrol">
                      {category.name[lang]}
                    </span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-8 text-center">
              <Link
                to="/catalog"
                className="inline-flex rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground"
              >
                {t.marketplace.viewCatalog}
              </Link>
            </div>
            <p className="mt-6 text-center text-xs text-muted-foreground">
              {t.marketplace.tndNote}
            </p>
          </div>
        </section>
      </main>

      <section id="about" aria-labelledby="about-title" dir={lang === "ar" ? "rtl" : "ltr"} className="bg-cream-light">
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 md:py-16">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Algorea Bazaar</p>
            <h2 id="about-title" className="mt-3 text-2xl font-extrabold text-petrol md:text-3xl">{t.about.title}</h2>
            <p className="mt-3 text-lg font-semibold text-coral">{t.about.tagline}</p>
            <ProductDescription text={t.about.intro} moreLabel={t.marketplace.more} lessLabel={t.marketplace.less} className="mt-5" textClassName="text-base leading-8 text-foreground" />
            <ProductDescription text={t.about.belief} moreLabel={t.marketplace.more} lessLabel={t.marketplace.less} className="mt-3" textClassName="text-base leading-8 text-muted-foreground" />
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm md:p-8">
            <h3 className="text-xl font-bold text-petrol">{t.about.whatTitle}</h3>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {t.about.items.map((item) => (
                <li key={item} className="flex items-start gap-3 rounded-xl bg-cream-light p-4 leading-7">
                  <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-coral" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <article className="rounded-2xl border border-border bg-card p-6">
              <h3 className="text-xl font-bold text-petrol">{t.about.missionTitle}</h3>
              <ProductDescription text={t.about.mission} moreLabel={t.marketplace.more} lessLabel={t.marketplace.less} className="mt-3" textClassName="text-base leading-8 text-muted-foreground" />
            </article>
            <article className="rounded-2xl border border-border bg-card p-6">
              <h3 className="text-xl font-bold text-petrol">{t.about.visionTitle}</h3>
              <ProductDescription text={t.about.vision} moreLabel={t.marketplace.more} lessLabel={t.marketplace.less} className="mt-3 text-base leading-8 text-muted-foreground" />
            </article>
          </div>

          <div>
            <h3 className="text-center text-xl font-bold text-petrol">{t.about.valuesTitle}</h3>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {t.about.values.map((value) => (
                <article key={value.title} className="rounded-2xl border border-border bg-card p-5 text-start">
                  <h4 className="font-bold text-coral">{value.title}</h4>
                  <ProductDescription text={value.text} moreLabel={t.marketplace.more} lessLabel={t.marketplace.less} className="mt-2" textClassName="text-sm leading-7 text-muted-foreground" />
                </article>
              ))}
            </div>
          </div>

          <p className="text-center text-lg font-bold text-petrol">{t.about.closing}</p>
        </div>
      </section>

      <section
        id="contact"
        aria-labelledby="contact-title"
        dir={lang === "ar" ? "rtl" : "ltr"}
        className="bg-background"
      >
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="mx-auto max-w-3xl rounded-3xl border border-border bg-cream-light p-6 text-center shadow-sm md:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Algorea Bazaar</p>
            <h2 id="contact-title" className="mt-3 text-2xl font-extrabold text-petrol md:text-3xl">
              {t.contact.title}
            </h2>
            <p className="mx-auto mt-4 max-w-2xl leading-8 text-muted-foreground">
              {t.contact.description}
            </p>
            <a
              href="mailto:contact.algoreabazaar@gmail.com"
              className="mt-6 inline-flex items-center justify-center rounded-full bg-accent px-7 py-3 font-semibold text-accent-foreground shadow-soft transition-transform hover:-translate-y-0.5"
            >
              {t.contact.button}
            </a>
            <p className="mt-4 text-sm font-medium text-petrol" dir="ltr">
              contact.algoreabazaar@gmail.com
            </p>
          </div>
        </div>
      </section>

      <footer className="bg-petrol text-cream">
        <div className="mx-auto max-w-6xl px-4 py-6 text-center text-sm">
          <div>© 2027 Algorea Bazaar. {t.footer}</div>
        </div>
      </footer>
    </div>
  );
}
