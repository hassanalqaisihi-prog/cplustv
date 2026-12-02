import { lazy, Suspense, useEffect, useState } from "react";
import * as React from "react";
import type { FormEvent } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { shouldShowPublicEscape } from "@/lib/publicNavigation";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { CinematicLayer } from "./components/cinematic/CinematicLayer";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useLocation } from "wouter";
import Home from "./pages/Home";
import NewsDetail from "./pages/NewsDetail";
import Profile from "./pages/Profile";
import FollowWelcome from "./components/FollowWelcome";
import { TaxonomyIndex } from "./components/TaxonomyExplorer";

// Set per-page meta title/description when routes change (L1 SEO).
function usePageMeta(title: string, description: string) {
  const [location] = useLocation();
  useEffect(() => {
    if (location === "/") return; // home uses static index.html meta
    // ThematicNews owns its data-driven title, description, canonical, and JSON-LD.
    if (location.startsWith("/topics/") || location.startsWith("/provinces/") || location.startsWith("/events/")) return;
    document.title = title;
    let og = document.querySelector('meta[property="og:title"]') as HTMLMetaElement | null;
    let desc = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    let ogDesc = document.querySelector('meta[property="og:description"]') as HTMLMetaElement | null;
    if (og) og.content = title;
    if (desc) desc.content = description;
    if (ogDesc) ogDesc.content = description;
  }, [location, title, description]);
}

// Lazy-load heavy pages so the initial bundle stays small.
const Admin = lazy(() => import("./pages/Admin"));
const About = lazy(() => import("./pages/About"));
const NewsArchive = lazy(() => import("./pages/NewsArchive"));
const ProgramsArchive = lazy(() => import("./pages/ProgramsArchive"));
const ProgramDetail = lazy(() => import("./pages/ProgramDetail"));
const AcademyArchive = lazy(() => import("./pages/AcademyArchive"));
const ReelsArchive = lazy(() => import("./pages/ReelsArchive"));
const TodayOnCPlus = lazy(() => import("./pages/TodayOnCPlus"));
const Legal = lazy(() => import("./pages/Legal"));
const Help = lazy(() => import("./pages/Help"));
const NewsCollections = lazy(() => import("./pages/NewsCollections"));
const ThematicNews = lazy(() => import("./pages/ThematicNews"));
const LammaHome = lazy(() => import("./pages/LammaHome").then(m => ({ default: m.LammaHome })));
const LammaLogin = lazy(() => import("./pages/LammaLogin"));
const LammaRegister = lazy(() => import("./pages/LammaRegister"));
const LammaReset = lazy(() => import("./pages/LammaReset"));
const LammaProfile = lazy(() => import("./pages/LammaProfile").then(m => ({ default: m.LammaProfile })));
const VerifiedProjects = lazy(() => import("./pages/VerifiedProjects").then(m => ({ default: m.VerifiedProjects })));
const LammaSearch = lazy(() => import("./pages/LammaSearch").then(m => ({ default: m.LammaSearch })));
const LammaMessages = lazy(() => import("./pages/LammaMessages"));
const LammaNotifications = lazy(() => import("./pages/LammaNotifications"));
const LammaExplore = lazy(() => import("./pages/LammaExplore"));
const LammaTag = lazy(() => import("./pages/LammaTag"));
const LammaDigest = lazy(() => import("./pages/LammaDigest"));
const LammaCommunities = lazy(() => import("./pages/LammaCommunities"));
const LammaCommunity = lazy(() => import("./pages/LammaCommunity"));
const LammaDashboard = lazy(() => import("./pages/LammaDashboard"));
const TemplateA = lazy(() => import("./pages/TemplateA"));
const TemplateB = lazy(() => import("./pages/TemplateB"));
const TemplateC = lazy(() => import("./pages/TemplateC"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[50vh] text-muted-foreground">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  );
}


export function PublicEscapeBar() {
  const [location, navigate] = useLocation();
  if (!shouldShowPublicEscape(location)) return null;

  const goBack = () => {
    if (window.history.length > 1) window.history.back();
    else navigate("/");
  };

  return (
    <nav dir="rtl" aria-label="التنقل في الصفحة الفرعية" className="relative z-[60] flex items-center justify-between border-b border-white/10 bg-[#090b28]/95 px-4 py-2 text-sm text-white shadow-lg backdrop-blur sm:px-6">
      <button type="button" onClick={goBack} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-bold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090b28]">
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
        رجوع
      </button>
      <a href="/" className="inline-flex min-h-11 items-center rounded-lg px-3 font-bold text-[#FFD015] transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090b28]">
        الرئيسية
      </a>
    </nav>
  );
}

function Router() {
  // make sure to consider if you need authentication for certain routes
  const [location] = useLocation();
  const isAdmin = location.startsWith("/admin");
  // Per-page SEO meta (L1)
  usePageMeta(
    location.startsWith("/most-read") ? "الأكثر قراءة هذا الأسبوع — قناة سي بلس الفضائية" : location.startsWith("/gallery") ? "الأخبار المصوّرة — قناة سي بلس الفضائية" : location.startsWith("/infographics") ? "إنفوجرافيك CPlus — قناة سي بلس الفضائية" : location === "/topics" ? "فهرس موضوعات الأخبار — قناة سي بلس الفضائية" : location.startsWith("/topics/") ? `أخبار الموضوع: ${decodeURIComponent(location.slice(8))} — قناة سي بلس` : location.startsWith("/provinces/") ? `أخبار محافظة: ${decodeURIComponent(location.slice(11))} — قناة سي بلس` : location.startsWith("/events/") ? `تغطية حدث: ${decodeURIComponent(location.slice(8))} — قناة سي بلس` : location.startsWith("/help") ? "مركز المساعدة — قناة سي بلس الفضائية" : location.startsWith("/privacy") ? "سياسة الخصوصية — قناة سي بلس الفضائية" : location.startsWith("/terms") ? "شروط الاستخدام — قناة سي بلس الفضائية" : location.startsWith("/today") ? "اليوم على CPlus — قناة سي بلس الفضائية" : location.startsWith("/programs") ? "أرشيف البرامج — قناة سي بلس الفضائية" : location.startsWith("/academy") ? "أكاديمية صناع المحتوى — قناة سي بلس" : location.startsWith("/reels") ? "أرشيف الريلزات — قناة سي بلس الفضائية" : location.startsWith("/about") ? "من نحن — قناة سي بلس الفضائية" : "",
    location.startsWith("/most-read") ? "ترتيب أسبوعي لأكثر أخبار قناة سي بلس قراءة." : location.startsWith("/gallery") ? "معرض الأخبار المصوّرة والتغطيات البصرية لقناة سي بلس الفضائية." : location.startsWith("/infographics") ? "إنفوجرافيك موحّد لأبرز الأخبار والمعلومات البصرية في قناة سي بلس." : location === "/topics" ? "تصفح موضوعات الأخبار المنشورة في غرفة أخبار قناة سي بلس." : location.startsWith("/topics/") ? "صفحة موضوعية تجمع أحدث أخبار وتصريحات الموضوع المختار من قناة سي بلس." : location.startsWith("/provinces/") ? "أخبار وتقارير قناة سي بلس المرتبطة بالمحافظة المختارة." : location.startsWith("/events/") ? "ملف إخباري يجمع تغطية الحدث وتحديثاته من قناة سي بلس." : location.startsWith("/help") ? "إجابات عن البث وحساب لمّة والنشر والمجتمعات والخصوصية." : location.startsWith("/privacy") ? "سياسة خصوصية مبسطة لموقع قناة سي بلس الفضائية." : location.startsWith("/terms") ? "شروط الاستخدام لموقع قناة سي بلس الفضائية." : location.startsWith("/today") ? "دليل يومي للبث المباشر وبرامج قناة سي بلس الفضائية ومواعيد الحلقات." : location.startsWith("/programs") ? "تصفح جميع برامج قناة سي بلس الفضائية وحلقاتها كاملة" : location.startsWith("/academy") ? "أكاديمية صناع المحتوى: كورسات ودروس لصناع المحتوى" : location.startsWith("/reels") ? "تصفح كل مقاطع الريلزات القصيرة من يوتيوب وتيك توك وإنستغرام لقناة سي بلس الفضائية" : location.startsWith("/about") ? "تعرف على قناة سي بلس الفضائية ورؤيتها ورسالتها" : "",
  );
  return (
    <>
      <PublicEscapeBar />
      <Switch>
        <Route path={"/"} component={Home} />
        <Route path={"/live"} component={Home} />
        <Route path={"/cplus-control"}>{() => <Suspense fallback={<PageLoader />}><Admin /></Suspense>}</Route>
        <Route path={"/cplus-control/"}>{() => <Suspense fallback={<PageLoader />}><Admin /></Suspense>}</Route>
        <Route path={"/admin"}>{() => <Suspense fallback={<PageLoader />}><Admin /></Suspense>}</Route>
        <Route path={"/about"}>{() => <Suspense fallback={<PageLoader />}><About /></Suspense>}</Route>
        <Route path={"/news"}>{() => <Suspense fallback={<PageLoader />}><NewsArchive /></Suspense>}</Route>
        <Route path={"/topics"}>{() => <TaxonomyIndex kind="topic" />}</Route>
        <Route path={"/provinces"}>{() => <TaxonomyIndex kind="province" />}</Route>
        <Route path={"/events"}>{() => <TaxonomyIndex kind="event" />}</Route>
        <Route path={"/most-read"}>{() => <Suspense fallback={<PageLoader />}><NewsCollections kind="top" /></Suspense>}</Route>
        <Route path={"/gallery"}>{() => <Suspense fallback={<PageLoader />}><NewsCollections kind="gallery" /></Suspense>}</Route>
        <Route path={"/infographics"}>{() => <Suspense fallback={<PageLoader />}><NewsCollections kind="infographics" /></Suspense>}</Route>
        <Route path={"/topics/:slug"}>{() => <Suspense fallback={<PageLoader />}><ThematicNews kind="topic" /></Suspense>}</Route>
        <Route path={"/provinces/:slug"}>{() => <Suspense fallback={<PageLoader />}><ThematicNews kind="province" /></Suspense>}</Route>
        <Route path={"/events/:slug"}>{() => <Suspense fallback={<PageLoader />}><ThematicNews kind="event" /></Suspense>}</Route>
        <Route path={"/today"}>{() => <Suspense fallback={<PageLoader />}><TodayOnCPlus /></Suspense>}</Route>
        <Route path={"/programs/:id"}>{() => <Suspense fallback={<PageLoader />}><ProgramDetail /></Suspense>}</Route>
        <Route path={"/programs"}>{() => <Suspense fallback={<PageLoader />}><ProgramsArchive /></Suspense>}</Route>
        <Route path={"/academy"}>{() => <Suspense fallback={<PageLoader />}><AcademyArchive /></Suspense>}</Route>
        <Route path={"/reels"}>{() => <Suspense fallback={<PageLoader />}><ReelsArchive /></Suspense>}</Route>
        <Route path={"/privacy"}>{() => <Suspense fallback={<PageLoader />}><Legal kind="privacy" /></Suspense>}</Route>
        <Route path={"/terms"}>{() => <Suspense fallback={<PageLoader />}><Legal kind="terms" /></Suspense>}</Route>
        <Route path={"/help"}>{() => <Suspense fallback={<PageLoader />}><Help /></Suspense>}</Route>
        <Route path={"/news/:id"} component={NewsDetail} />
        <Route path={"/profile"} component={Profile} />
        <Route path={"/template/a"}>{() => <Suspense fallback={<PageLoader />}><TemplateA /></Suspense>}</Route>
        <Route path={"/template/b"}>{() => <Suspense fallback={<PageLoader />}><TemplateB /></Suspense>}</Route>
        <Route path={"/template/c"}>{() => <Suspense fallback={<PageLoader />}><TemplateC /></Suspense>}</Route>
        <Route path={"/404"} component={NotFound} />
        <Route path={"/lamma"}>{() => <Suspense fallback={<PageLoader />}><LammaHome /></Suspense>}</Route>
        <Route path={"/lamma/login"}>{() => <Suspense fallback={<PageLoader />}><LammaLogin /></Suspense>}</Route>
        <Route path={"/lamma/register"}>{() => <Suspense fallback={<PageLoader />}><LammaRegister /></Suspense>}</Route>
        <Route path={"/lamma/reset"}>{() => <Suspense fallback={<PageLoader />}><LammaReset /></Suspense>}</Route>
        <Route path={"/lamma/search"}>{() => <Suspense fallback={<PageLoader />}><LammaSearch /></Suspense>}</Route>
        <Route path={"/lamma/messages"}>{() => <Suspense fallback={<PageLoader />}><LammaMessages /></Suspense>}</Route>
        <Route path={"/lamma/notifications"}>{() => <Suspense fallback={<PageLoader />}><LammaNotifications /></Suspense>}</Route>
        <Route path={"/lamma/explore"}>{() => <Suspense fallback={<PageLoader />}><LammaExplore /></Suspense>}</Route>
        <Route path={"/lamma/tag/:tag"}>{() => <Suspense fallback={<PageLoader />}><LammaTag /></Suspense>}</Route>
        <Route path={"/lamma/digest"}>{() => <Suspense fallback={<PageLoader />}><LammaDigest /></Suspense>}</Route>
        <Route path={"/lamma/communities"}>{() => <Suspense fallback={<PageLoader />}><LammaCommunities /></Suspense>}</Route>
        <Route path={"/lamma/c/:slug"}>{() => <Suspense fallback={<PageLoader />}><LammaCommunity /></Suspense>}</Route>
        <Route path={"/lamma/me"}>{() => <Suspense fallback={<PageLoader />}><LammaDashboard /></Suspense>}</Route>
        <Route path={"/lamma/u/:username"}>{() => <Suspense fallback={<PageLoader />}><LammaProfile /></Suspense>}</Route>
        <Route path={"/lamma/projects"}>{() => <Suspense fallback={<PageLoader />}><VerifiedProjects /></Suspense>}</Route>
        <Route component={NotFound} />
      </Switch>
      {!isAdmin && <FollowWelcome />}
      {!isAdmin && <CinematicLayer />}
    </>
  );
}

import { LammaTRPCProvider } from "./lib/lamma/trpc";

function LammaRoutes() {
  const [location] = useLocation();
  if (!location.startsWith("/lamma")) return null;
  return null;
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark" switchable>
        <TooltipProvider>
          <Toaster />
          <LammaTRPCProvider>
            <Router />
            <LammaRoutes />
          </LammaTRPCProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
