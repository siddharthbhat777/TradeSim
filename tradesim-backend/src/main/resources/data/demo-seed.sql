CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
    v_password_hash TEXT := crypt('Demo@1234', gen_salt('bf', 12));
    v_admin_id UUID;

    v_rep_primary_id UUID := '11111111-1111-4111-8111-000000000001'::uuid;
    v_rep_manager1_id UUID := '11111111-1111-4111-8111-000000000002'::uuid;
    v_rep_manager2_id UUID := '11111111-1111-4111-8111-000000000003'::uuid;
    v_trader1_id UUID := '11111111-1111-4111-8111-000000000004'::uuid;
    v_trader2_id UUID := '11111111-1111-4111-8111-000000000005'::uuid;
    v_trader3_id UUID := '11111111-1111-4111-8111-000000000006'::uuid;

    v_wallet_rep_primary_id UUID := '22222222-2222-4222-8222-000000000001'::uuid;
    v_wallet_rep_manager1_id UUID := '22222222-2222-4222-8222-000000000002'::uuid;
    v_wallet_rep_manager2_id UUID := '22222222-2222-4222-8222-000000000003'::uuid;
    v_wallet_trader1_id UUID := '22222222-2222-4222-8222-000000000004'::uuid;
    v_wallet_trader2_id UUID := '22222222-2222-4222-8222-000000000005'::uuid;
    v_wallet_trader3_id UUID := '22222222-2222-4222-8222-000000000006'::uuid;

    v_company_id UUID := '33333333-3333-4333-8333-000000000001'::uuid;
BEGIN
    SELECT id INTO v_admin_id
    FROM users
    WHERE role = 'ADMIN'
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_admin_id IS NULL THEN
        v_admin_id := v_rep_primary_id;
    END IF;

    INSERT INTO users (
        id, full_name, username, email, password, linked_bank_name,
        role, account_status, theme_preference, country_code, bank_balance, is_bot,
        created_at, updated_at
    ) VALUES
        (v_rep_primary_id, 'Aarav Mehta', 'demo_rep_primary', 'rep.primary@demo.tradesim.app', v_password_hash, 'HDFC Bank', 'COMPANY_REPRESENTATIVE', 'ACTIVE', 'SYSTEM', 'IN', 10000000.0000, false, NOW(), NOW()),
        (v_rep_manager1_id, 'Priya Nair', 'demo_rep_manager1', 'rep.manager1@demo.tradesim.app', v_password_hash, 'ICICI Bank', 'COMPANY_REPRESENTATIVE', 'ACTIVE', 'SYSTEM', 'IN', 10000000.0000, false, NOW(), NOW()),
        (v_rep_manager2_id, 'Rohan Kulkarni', 'demo_rep_manager2', 'rep.manager2@demo.tradesim.app', v_password_hash, 'Axis Bank', 'COMPANY_REPRESENTATIVE', 'ACTIVE', 'SYSTEM', 'IN', 10000000.0000, false, NOW(), NOW()),
        (v_trader1_id, 'Vikram Deshmukh', 'demo_trader1', 'trader1@demo.tradesim.app', v_password_hash, 'State Bank of India', 'USER', 'ACTIVE', 'SYSTEM', 'IN', 10000000.0000, false, NOW(), NOW()),
        (v_trader2_id, 'Ananya Iyer', 'demo_trader2', 'trader2@demo.tradesim.app', v_password_hash, 'JPMorgan Chase', 'USER', 'ACTIVE', 'SYSTEM', 'US', 10000000.0000, false, NOW(), NOW()),
        (v_trader3_id, 'Kabir Malhotra', 'demo_trader3', 'trader3@demo.tradesim.app', v_password_hash, 'Kotak Mahindra Bank', 'USER', 'ACTIVE', 'SYSTEM', 'IN', 10000000.0000, false, NOW(), NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO trading_accounts (
        id, user_id, base_currency, margin_loan, leverage, maintenance_margin_percent,
        created_at, updated_at
    ) VALUES
        ('44444444-4444-4444-8444-000000000001'::uuid, v_rep_primary_id, 'INR', 0.0000, 5, 25.00, NOW(), NOW()),
        ('44444444-4444-4444-8444-000000000002'::uuid, v_rep_manager1_id, 'INR', 0.0000, 5, 25.00, NOW(), NOW()),
        ('44444444-4444-4444-8444-000000000003'::uuid, v_rep_manager2_id, 'INR', 0.0000, 5, 25.00, NOW(), NOW()),
        ('44444444-4444-4444-8444-000000000004'::uuid, v_trader1_id, 'INR', 0.0000, 5, 25.00, NOW(), NOW()),
        ('44444444-4444-4444-8444-000000000005'::uuid, v_trader2_id, 'USD', 0.0000, 5, 25.00, NOW(), NOW()),
        ('44444444-4444-4444-8444-000000000006'::uuid, v_trader3_id, 'INR', 0.0000, 5, 25.00, NOW(), NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO wallets (
        id, user_id, multi_currency_status, rejection_reason,
        created_at, updated_at
    ) VALUES
        (v_wallet_rep_primary_id, v_rep_primary_id, 'UNREQUESTED', NULL, NOW(), NOW()),
        (v_wallet_rep_manager1_id, v_rep_manager1_id, 'UNREQUESTED', NULL, NOW(), NOW()),
        (v_wallet_rep_manager2_id, v_rep_manager2_id, 'UNREQUESTED', NULL, NOW(), NOW()),
        (v_wallet_trader1_id, v_trader1_id, 'UNREQUESTED', NULL, NOW(), NOW()),
        (v_wallet_trader2_id, v_trader2_id, 'UNREQUESTED', NULL, NOW(), NOW()),
        (v_wallet_trader3_id, v_trader3_id, 'UNREQUESTED', NULL, NOW(), NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO wallet_buckets (
        id, wallet_id, currency, balance, locked_balance,
        created_at, updated_at
    ) VALUES
        ('55555555-5555-4555-8555-000000000001'::uuid, v_wallet_rep_primary_id, 'INR', 0.0000, 0.0000, NOW(), NOW()),
        ('55555555-5555-4555-8555-000000000002'::uuid, v_wallet_rep_manager1_id, 'INR', 0.0000, 0.0000, NOW(), NOW()),
        ('55555555-5555-4555-8555-000000000003'::uuid, v_wallet_rep_manager2_id, 'INR', 0.0000, 0.0000, NOW(), NOW()),
        ('55555555-5555-4555-8555-000000000004'::uuid, v_wallet_trader1_id, 'INR', 0.0000, 0.0000, NOW(), NOW()),
        ('55555555-5555-4555-8555-000000000005'::uuid, v_wallet_trader2_id, 'USD', 0.0000, 0.0000, NOW(), NOW()),
        ('55555555-5555-4555-8555-000000000006'::uuid, v_wallet_trader3_id, 'INR', 0.0000, 0.0000, NOW(), NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO companies (
        id, name, code, country, status,
        created_at, updated_at
    ) VALUES
        (v_company_id, 'NovaGrid Technologies Ltd', 'NOVAGRID', 'IN', 'ACTIVE', NOW(), NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO company_representative_assignments (
        id, company_id, user_id, assigned_by_user_id, assignment_role, status,
        revoked_at, revoked_by_user_id, created_at, updated_at
    ) VALUES
        ('66666666-6666-4666-8666-000000000001'::uuid, v_company_id, v_rep_primary_id, v_admin_id, 'PRIMARY_CONTACT', 'ACTIVE', NULL, NULL, NOW(), NOW()),
        ('66666666-6666-4666-8666-000000000002'::uuid, v_company_id, v_rep_manager1_id, v_admin_id, 'MANAGER', 'ACTIVE', NULL, NULL, NOW(), NOW()),
        ('66666666-6666-4666-8666-000000000003'::uuid, v_company_id, v_rep_manager2_id, v_admin_id, 'MANAGER', 'ACTIVE', NULL, NULL, NOW(), NOW())
    ON CONFLICT DO NOTHING;
END $$;