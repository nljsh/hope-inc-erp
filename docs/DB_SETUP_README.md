# HOPE ERP - Local Database Setup (No Docker)

## 1. Prerequisites
- PostgreSQL installed locally (or Supabase PostgreSQL connection string)
- Node.js (v18+ recommended) with `pg` installed

## 2. Environment Configuration
Set `DATABASE_URL` in your environment or `.env` file:
  export DATABASE_URL="postgresql://postgres:password@localhost:5432/hope_erp"

## 3. Run Migrations
  node scripts/migrate.js
