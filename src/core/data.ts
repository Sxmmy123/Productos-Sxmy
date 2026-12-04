import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api";
import { useSession } from "./session";
import type { Product } from "../types";
export function useProducts() {
  const { profile } = useSession();
  return useQuery<Product[]>({
    queryKey: ["products", profile?.uid],
    queryFn: () => api.getProducts(),
    enabled: !!profile,
    staleTime: 60000,
  });
}
export function useRefreshProducts() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["products"] });
}
