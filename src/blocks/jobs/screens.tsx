import ListingBoard from '../../platform/listings/ListingBoard'
import ListingDetail from '../../platform/listings/ListingDetail'
import ListingForm from '../../platform/listings/ListingForm'

export const Board = () => <ListingBoard kinds={['job']} basePath="jobs" titleKey="jobs.title" noteKey="jobs.note" />
export const Form = () => <ListingForm kinds={['job']} basePath="jobs" />
export const Detail = () => <ListingDetail basePath="jobs" />
