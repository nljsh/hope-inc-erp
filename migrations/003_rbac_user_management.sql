CREATE TABLE IF NOT EXISTS public.role (
  role_code VARCHAR(30) PRIMARY KEY,
  role_name VARCHAR(100) NOT NULL,
  description TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  stamp TEXT
);

CREATE TABLE IF NOT EXISTS public.module (
  module_code VARCHAR(40) PRIMARY KEY,
  module_name VARCHAR(100) NOT NULL UNIQUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  stamp TEXT
);

CREATE TABLE IF NOT EXISTS public.rights_catalogue (
  right_code VARCHAR(80) PRIMARY KEY,
  module_code VARCHAR(40) NOT NULL REFERENCES public.module(module_code),
  action_name VARCHAR(80) NOT NULL,
  description TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  stamp TEXT
);

CREATE TABLE IF NOT EXISTS public.app_user (
  user_id BIGSERIAL PRIMARY KEY,
  email VARCHAR(180) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  password_hash TEXT,
  must_set_password BOOLEAN NOT NULL DEFAULT TRUE,
  role_code VARCHAR(30) NOT NULL DEFAULT 'user' REFERENCES public.role(role_code),
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  empno VARCHAR(30),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  stamp TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_permission (
  user_permission_id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.app_user(user_id) ON DELETE CASCADE,
  right_code VARCHAR(80) NOT NULL REFERENCES public.rights_catalogue(right_code),
  granted BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  stamp TEXT,
  UNIQUE (user_id, right_code)
);

CREATE INDEX IF NOT EXISTS idx_app_user_role ON public.app_user(role_code);
CREATE INDEX IF NOT EXISTS idx_app_user_blocked ON public.app_user(blocked);
CREATE INDEX IF NOT EXISTS idx_user_permission_active ON public.user_permission(user_id) WHERE is_deleted = FALSE;
