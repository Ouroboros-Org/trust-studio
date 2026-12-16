import { products } from '../engine/ear'
export const kinds = ['All', 'Studs', 'Hoops', 'Clusters']
export const metals = ['Gold', 'Silver', 'Rose'] as const
export const catalogue = products.map((p, id) => ({ ...p, id }))
