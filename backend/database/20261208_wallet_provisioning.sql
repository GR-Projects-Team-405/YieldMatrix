BEGIN;

INSERT INTO wallets (account_type) VALUES ('simulation_source') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION provision_approved_user_wallet() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.approval_status = 'approved' AND NEW.role IN ('buyer', 'farmer') THEN
    INSERT INTO wallets (owner_id, account_type)
    VALUES (NEW.id, NEW.role)
    ON CONFLICT (owner_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS provision_approved_user_wallet ON users;
CREATE TRIGGER provision_approved_user_wallet
AFTER INSERT OR UPDATE OF approval_status, role ON users
FOR EACH ROW EXECUTE FUNCTION provision_approved_user_wallet();

INSERT INTO wallets (owner_id, account_type)
SELECT id, role FROM users
WHERE approval_status = 'approved' AND role IN ('buyer', 'farmer')
ON CONFLICT (owner_id) DO NOTHING;

COMMIT;
