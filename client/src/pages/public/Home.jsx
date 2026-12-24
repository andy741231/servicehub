import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../utils/api';
import { Globe } from 'lucide-react';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../site/siteTheme';
import { SiteHeader, SiteFooter } from '../../site/SiteChrome';
import SiteSections, { shapeAbove, shownSections } from '../../site/SiteSections';
import SystemPage from '../../site/SystemPage';

/**
 * Public site page. Rendering lives in src/site/ (shared with the web
 * editor's canvas so what you edit is what visitors see); this component
 * only loads the page, handles the empty/draft states and applies the theme.
 */
export default function PublicHome({ previewData = null, previewMode = false }) {
  const { slug } = useParams();           // undefined on /, set on /:slug
  const navigate = useNavigate();

  const [loading,        setLoading]        = useState(!previewMode);
  const [pageData,       setPageData]       = useState(null);
  const [draftTemplates, setDraftTemplates] = useState(null);

  useEffect(() => {
    if (!pageData || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('.public-site .public-reveal').forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [pageData]);

  useEffect(() => {
    if (previewMode && previewData) {
      setPageData(previewData);
      setLoading(false);
      return;
    }
    const pageSlug = slug || 'home';
    api.get(`/web/page/${pageSlug}`)
      .then(({ data }) => { setPageData(data); setLoading(false); })
      .catch(async (error) => {
        // The page has a new address: go there (this effect then loads it).
        const movedTo = error.response?.data?.movedTo;
        if (movedTo) {
          navigate(`${movedTo === 'home' ? '/' : `/${movedTo}`}${window.location.search}${window.location.hash}`, { replace: true });
          return;
        }
        try {
          const { data } = await api.get('/web/draft-templates');
          setDraftTemplates(data);
        } catch (e) {
          console.error('Failed to fetch draft templates:', e);
        }
        setLoading(false);
      });
  }, [previewMode, previewData, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Without a page to show: one of the two system templates, with its own name in the browser's tab.
  const which = !slug || slug === 'home' ? 'homeDraft' : 'pageDraft';
  const systemLook = pageData ? null : draftTemplates?.[which];
  const tabTitle = systemLook?.title;
  useEffect(() => {
    if (!tabTitle) return undefined;
    const before = document.title;
    document.title = tabTitle;
    return () => { document.title = before; };
  }, [tabTitle]);

  const siteTokens = resolveSiteTokens(pageData?.siteStyle);
  useSiteFonts(siteTokens, !!pageData);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse flex flex-col items-center">
          <Globe className="w-12 h-12 text-primary mb-4" />
          <div className="h-4 bg-surface-tertiary rounded w-32" />
        </div>
      </div>
    );
  }

  if (!pageData) {
    if (systemLook) return <SystemPage which={which} look={systemLook} />;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center p-8 bg-background">
        <h1 className="text-3xl font-bold text-text-base mb-4">Page Not Found</h1>
        <p className="text-subtle mb-8">The page you&#39;re looking for doesn&#39;t exist.</p>
        {!previewMode && <a href="/" className="text-primary hover:underline">Go home</a>}
      </div>
    );
  }

  return (
    <div className="public-site min-h-screen bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
      <SiteHeader pageData={pageData} />
      <main id="main-content" role="main"><SiteSections pageData={pageData} /></main>
      <SiteFooter pageData={pageData} under={shapeAbove(shownSections(pageData.sections).at(-1))} />
    </div>
  );
}
