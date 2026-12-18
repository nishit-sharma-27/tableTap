import CheckInScreen from "../../../../../components/CheckInScreen";

export default async function TableCheckInPage({ params }) {
  const { slug, tableId } = await params;
  return <CheckInScreen initialSlug={slug} initialTable={tableId} />;
}
