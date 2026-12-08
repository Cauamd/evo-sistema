"use client";

import type { ID, Product } from "../types";
import { uid } from "../format";
import { LOW_STOCK, stockLevelOf } from "../domain/stock";
import { db, useDB } from "./db";
import { useUI } from "./ui";
import { listsApi } from "./lists";
import { stockApi } from "./stock";

export type ProductInput = Pick<Product, "name" | "category" | "cost" | "price" | "stock"> & Partial<Pick<Product, "minStock" | "service">>;

export interface ProductSnapshot {
  product?: Product;
  index: number;
}

export { LOW_STOCK };

export const productsApi = {
  list: () => db.get().products,
  get: (id: ID) => db.get().products.find((p) => p.id === id),
  create(input: ProductInput): Product {
    const category = listsApi.ensure("categories", input.category);
    const stock = input.service ? 0 : Math.max(0, Math.floor(input.stock));
    const p: Product = { ...input, stock: 0, category, id: uid("p"), priceHistory: [], createdAt: new Date().toISOString() };
    db.set((s) => ({ products: [p, ...s.products] }));
    // o saldo inicial entra como movimentação, para o histórico começar certo
    if (stock > 0) stockApi.apply([{ productId: p.id, delta: stock, type: "entrada", reason: "Saldo inicial" }]);
    useUI.getState().markStep("produto");
    return { ...p, stock };
  },
  /** Editar o estoque pelo cadastro vira um "ajuste" no histórico */
  update(id: ID, patch: Partial<ProductInput>) {
    if (patch.category) patch = { ...patch, category: listsApi.ensure("categories", patch.category) };
    const { stock, ...rest } = patch;
    db.set((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, ...rest, ...(rest.service ? { stock: 0 } : {}) } : p)) }));
    const p = db.get().products.find((x) => x.id === id);
    if (p && !p.service && stock !== undefined && Math.floor(stock) !== p.stock) {
      stockApi.apply([{ productId: id, delta: Math.max(0, Math.floor(stock)) - p.stock, type: "ajuste", reason: "Editado no cadastro" }]);
    }
  },
  adjustStock(id: ID, delta: number, reason = "Ajuste") {
    stockApi.apply([{ productId: id, delta, type: delta >= 0 ? "entrada" : "saida", reason }]);
  },
  remove(id: ID): ProductSnapshot {
    const index = db.get().products.findIndex((p) => p.id === id);
    const product = db.get().products[index];
    db.set((s) => ({ products: s.products.filter((p) => p.id !== id) }));
    return { product, index };
  },
  restore({ product, index }: ProductSnapshot) {
    if (!product) return;
    db.set((s) => {
      const next = [...s.products];
      next.splice(index, 0, product);
      return { products: next };
    });
  },
};

/** "sem" | "baixo" | "ok", considerando o estoque mínimo do produto e serviços */
export const stockLevel = (p: Pick<Product, "stock" | "minStock" | "service">) => stockLevelOf(p);

export const useProducts = () => useDB((s) => s.products);
