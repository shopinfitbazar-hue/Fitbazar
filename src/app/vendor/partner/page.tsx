import Link from "next/link";
import Header from "@/components/Header";

export default function VendorPartnerPage() {
  return <main><Header /><section className="container py-8">
    <h1>Your free Fit Bazar shop</h1>
    <p className="my-4 max-w-lg">Listing products and receiving enquiries are free. Fit Bazar takes zero commission on new orders during launch.</p>
    <div className="flex flex-wrap gap-3"><Link href="/vendor/store-preview" className="btn-primary">Share your shop QR</Link>
    <Link href="/vendor/settings" className="btn-ghost">Set up shop contacts</Link></div>
  </section></main>;
}
