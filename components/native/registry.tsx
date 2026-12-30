import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiePolicyPage from "./CookiePolicyPage";
import MashupGuidePage from "./MashupGuidePage";
import FairUseGuidePage from "./FairUseGuidePage";
import MashupTipsPage from "./MashupTipsPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPolicyPage from "./RefundPolicyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";
import WhatIsMashupPage from "./WhatIsMashupPage";
import WhereToFindAcapellasPage from "./WhereToFindAcapellasPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiePolicyPage,
  "/how-to-mashup-two-songs/": MashupGuidePage,
  "/mashup-copyright-fair-use/": FairUseGuidePage,
  "/mashup-tips/": MashupTipsPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund-policy/": RefundPolicyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
  "/what-is-a-mashup/": WhatIsMashupPage,
  "/mashup-examples/": MashupGuidePage,
  "/where-to-find-acapellas-for-mashups/": WhereToFindAcapellasPage,
};

