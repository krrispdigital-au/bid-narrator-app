-- Row Level Security Policies for BID Narrator Tables
-- These policies ensure data isolation and proper access control

-- ============================================================
-- HELPER FUNCTION: Check if user is admin
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid()
    AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- BID_NARRATIVES: User can only access their own narratives
-- ============================================================
ALTER TABLE public.bid_narratives ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own narratives
CREATE POLICY "Users can view own narratives"
  ON public.bid_narratives
  FOR SELECT
  USING (user_id = auth.uid());

-- Policy: Users can insert their own narratives
CREATE POLICY "Users can insert own narratives"
  ON public.bid_narratives
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Policy: Users can update their own narratives
CREATE POLICY "Users can update own narratives"
  ON public.bid_narratives
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Policy: Users can delete their own narratives
CREATE POLICY "Users can delete own narratives"
  ON public.bid_narratives
  FOR DELETE
  USING (user_id = auth.uid());

-- Policy: Admins can view all narratives (for admin dashboard)
CREATE POLICY "Admins can view all narratives"
  ON public.bid_narratives
  FOR SELECT
  USING (public.is_admin());

-- ============================================================
-- CLIENT_SCENARIOS: User can only access their own scenarios
-- ============================================================
ALTER TABLE public.client_scenarios ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own scenarios
CREATE POLICY "Users can view own scenarios"
  ON public.client_scenarios
  FOR SELECT
  USING (user_id = auth.uid());

-- Policy: Users can insert their own scenarios
CREATE POLICY "Users can insert own scenarios"
  ON public.client_scenarios
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Policy: Users can update their own scenarios
CREATE POLICY "Users can update own scenarios"
  ON public.client_scenarios
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Policy: Users can delete their own scenarios
CREATE POLICY "Users can delete own scenarios"
  ON public.client_scenarios
  FOR DELETE
  USING (user_id = auth.uid());

-- Policy: Admins can view all scenarios (for admin dashboard)
CREATE POLICY "Admins can view all scenarios"
  ON public.client_scenarios
  FOR SELECT
  USING (public.is_admin());

-- ============================================================
-- LENDERS: All authenticated users can read, only admins can write
-- ============================================================
ALTER TABLE public.lenders ENABLE ROW LEVEL SECURITY;

-- Policy: All authenticated users can view active lenders
CREATE POLICY "Authenticated users can view lenders"
  ON public.lenders
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Policy: Only admins can insert lenders
CREATE POLICY "Admins can insert lenders"
  ON public.lenders
  FOR INSERT
  WITH CHECK (public.is_admin());

-- Policy: Only admins can update lenders
CREATE POLICY "Admins can update lenders"
  ON public.lenders
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Policy: Only admins can delete lenders
CREATE POLICY "Admins can delete lenders"
  ON public.lenders
  FOR DELETE
  USING (public.is_admin());

-- ============================================================
-- LENDER_PRODUCTS: All authenticated users can read, only admins can write
-- ============================================================
ALTER TABLE public.lender_products ENABLE ROW LEVEL SECURITY;

-- Policy: All authenticated users can view products
CREATE POLICY "Authenticated users can view products"
  ON public.lender_products
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Policy: Only admins can insert products
CREATE POLICY "Admins can insert products"
  ON public.lender_products
  FOR INSERT
  WITH CHECK (public.is_admin());

-- Policy: Only admins can update products
CREATE POLICY "Admins can update products"
  ON public.lender_products
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Policy: Only admins can delete products
CREATE POLICY "Admins can delete products"
  ON public.lender_products
  FOR DELETE
  USING (public.is_admin());

-- ============================================================
-- LENDER_POLICIES: All authenticated users can read, only admins can write
-- ============================================================
ALTER TABLE public.lender_policies ENABLE ROW LEVEL SECURITY;

-- Policy: All authenticated users can view policies
CREATE POLICY "Authenticated users can view policies"
  ON public.lender_policies
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Policy: Only admins can insert policies
CREATE POLICY "Admins can insert policies"
  ON public.lender_policies
  FOR INSERT
  WITH CHECK (public.is_admin());

-- Policy: Only admins can update policies
CREATE POLICY "Admins can update policies"
  ON public.lender_policies
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Policy: Only admins can delete policies
CREATE POLICY "Admins can delete policies"
  ON public.lender_policies
  FOR DELETE
  USING (public.is_admin());

-- ============================================================
-- GRANT SERVICE ROLE BYPASS
-- The service role (used by server-side code) bypasses RLS
-- This is handled automatically by Supabase
-- ============================================================
