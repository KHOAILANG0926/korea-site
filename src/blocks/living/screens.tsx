import ListingBoard from '../../platform/listings/ListingBoard'
import ListingDetail from '../../platform/listings/ListingDetail'
import ListingForm from '../../platform/listings/ListingForm'

const KINDS = ['room', 'used', 'shop'] as const
export const Board = () => <ListingBoard kinds={[...KINDS]} basePath="living" titleKey="living.title" noteKey="living.note" />
export const Form = () => <ListingForm kinds={[...KINDS]} basePath="living" />
export const Detail = () => <ListingDetail basePath="living" />
