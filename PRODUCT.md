# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Safar Gold staff use the system during in-store service: customer service staff manage queues and customer sessions, Finance confirms payments, and administrators manage the system. Customers use a kiosk and customer-facing tablet; a store display shows queue information.

## Product Purpose

Connect queueing, gold inspection, customer confirmation, documents and manual payment confirmation in one traceable service journey. Customers can see inspection results and transaction values before agreeing.

## Operating Context

The system runs on desktop, tablets, a touchscreen kiosk and TV. Physical printer, speaker, scales and XRF integrations are subject to device selection and testing. Service may wait for internet connectivity to return in V1.

## Capabilities and Constraints

The agreed stack is SvelteKit, Node.js, GraphQL, PostgreSQL and Docker. Public registration is disabled. Finance confirms payments manually; V1 has no payment gateway. The public landing page is at `/`; store contact details live in `src/lib/landing-contact.ts`. Pricing rules, document text and mandatory inspection steps remain open decisions in the V1 specification.

## Brand Commitments

The product is Safar Gold. Brand assets are stored in `src/lib/assets/` (landing photos in `src/lib/assets/landing/`); the supplied Bumi Emas video is a reference for transparent service flow, not a design to copy.

## Evidence on Hand

The requirements brief and implementation specification are in `docs/brief-system-requirement-safar-gold-v1.md` and `specs/safar-gold-rebuild-v1.md`.
