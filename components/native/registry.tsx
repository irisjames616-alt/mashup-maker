import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPolicyPage from "./RefundPolicyPage";
import TermsPage from "./TermsPage";
import MashupGuidePage from "./MashupGuidePage";
import FairUseGuidePage from "./FairUseGuidePage";
import MashupTipsPage from "./MashupTipsPage";
import WhatIsMashupPage from "./WhatIsMashupPage";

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
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund-policy/": RefundPolicyPage,
  "/terms/": TermsPage,
  "/how-to-mashup-two-songs/": MashupGuidePage,
  "/mashup-copyright-fair-use/": FairUseGuidePage,
  "/mashup-tips/": MashupTipsPage,
  "/what-is-a-mashup/": WhatIsMashupPage,
};

