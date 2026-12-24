import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import CopyrightPage from "./CopyrightPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import Mp3ExportPage from "./Mp3ExportPage";
import HowToMashupPage from "./HowToMashupPage";
import SongsToMashupPage from "./SongsToMashupPage";
import MashupCopyrightPage from "./MashupCopyrightPage";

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
  "/about/": AboutPage,
  "/contact/": ContactPage,
  "/copyright/": CopyrightPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/mashup-maker-online-free-mp3/": Mp3ExportPage,
  "/how-to-make-a-mashup-of-two-songs/": HowToMashupPage,
  "/songs-to-mashup-together/": SongsToMashupPage,
  "/mashup-copyright/": MashupCopyrightPage,
};

