CREATE OR REPLACE FUNCTION public.audit_user()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_actor TEXT;
BEGIN
  v_actor := NULLIF(BTRIM(current_setting('app.current_user', true)), '');
  IF v_actor IS NOT NULL THEN
    RETURN v_actor;
  END IF;

  RETURN COALESCE(
    NULLIF(BTRIM(current_setting('request.jwt.claim.email', true)), ''),
    current_user
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.log_table_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_actor TEXT := public.audit_user();
  v_key TEXT;
BEGIN
  v_key := COALESCE(
    to_jsonb(NEW)->>'custno',
    to_jsonb(NEW)->>'prodcode',
    to_jsonb(NEW)->>'empno',
    to_jsonb(NEW)->>'transno',
    to_jsonb(NEW)->>'user_id',
    to_jsonb(OLD)->>'custno',
    to_jsonb(OLD)->>'prodcode',
    to_jsonb(OLD)->>'empno',
    to_jsonb(OLD)->>'transno',
    to_jsonb(OLD)->>'user_id',
    ''
  );

  INSERT INTO public.audit_log (table_name, action, record_key, action_by, action_at)
  VALUES (TG_TABLE_NAME, TG_OP, v_key, v_actor, NOW());

  RETURN COALESCE(NEW, OLD);
END;
$$;
