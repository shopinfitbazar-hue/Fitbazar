import { ProductGridSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <main className="bg-page">
      <div className="container py-6">
        <div className="hero-skeleton overflow-hidden rounded-[8px]">
          <div className="skeleton h-[230px] rounded-none sm:h-[320px] lg:h-[420px]" />
          <div className="bg-[#101827] p-5 sm:p-6 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:p-8">
            <div className="w-full max-w-[44rem]">
              <div className="skeleton h-8 w-full max-w-[30rem] rounded-[6px]" />
              <div className="mt-3 skeleton h-5 w-full max-w-[36rem] rounded-[6px]" />
            </div>
            <div className="mt-5 flex gap-3 lg:mt-0">
              <div className="skeleton h-11 w-28 rounded-[6px]" />
              <div className="skeleton h-11 w-36 rounded-[6px]" />
            </div>
          </div>
        </div>

        <section className="section-shell mt-6">
          <div className="mb-5 skeleton h-10 w-56 rounded-full" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ProductGridSkeleton />
          </div>
        </section>
      </div>
    </main>
  );
}
