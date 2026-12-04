import { listCategories } from '@/lib/finance/categories'
import { CategoriesView } from './categories-view'

export default async function Page() {
  const categories = await listCategories()
  return <CategoriesView categories={categories} />
}
