CREATE OR REPLACE FUNCTION public.log_product_price_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid;
BEGIN
  SELECT id INTO v_user FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  IF COALESCE(OLD.price,0) IS DISTINCT FROM COALESCE(NEW.price,0) THEN
    INSERT INTO product_price_history (product_id, field_name, old_value, new_value, changed_by)
    VALUES (NEW.id, 'price', COALESCE(OLD.price,0), COALESCE(NEW.price,0), v_user);
  END IF;
  IF COALESCE(OLD.cost_price,0) IS DISTINCT FROM COALESCE(NEW.cost_price,0) THEN
    INSERT INTO product_price_history (product_id, field_name, old_value, new_value, changed_by)
    VALUES (NEW.id, 'cost_price', COALESCE(OLD.cost_price,0), COALESCE(NEW.cost_price,0), v_user);
  END IF;
  IF COALESCE(OLD.ck_price,0) IS DISTINCT FROM COALESCE(NEW.ck_price,0) THEN
    INSERT INTO product_price_history (product_id, field_name, old_value, new_value, changed_by)
    VALUES (NEW.id, 'ck_price', COALESCE(OLD.ck_price,0), COALESCE(NEW.ck_price,0), v_user);
  END IF;
  RETURN NEW;
END; $$;