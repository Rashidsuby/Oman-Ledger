# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Lahb Al Shahba Business App

A complete mobile-first business management app at `/` (artifacts/lahb-al-shahba).

### Features
- **Admin Portal** (PIN: 1234): Business settings, logo upload, CSV import for customers/products, profit reports
- **Salesman Portal**: New invoice with multi-product support, customer debt tracking
- **PDF Invoices**: jsPDF + jspdf-autotable with logo/business details, OMR currency (3 decimal places)
- **WhatsApp Sharing**: Direct share invoices to customer WhatsApp
- **Master Ledger**: View all debt; admin-only debt settlement
- **Per-invoice pricing**: Selling price can be set per item in each invoice

### Data Storage
- All data stored in LocalStorage (customers, products, invoices, business settings)
- No backend required — fully client-side

### Tech
- React + Vite
- jsPDF + jspdf-autotable for PDF generation
- PapaParse for CSV import
- "Luxury Tech" dark theme (deep black + gold)
