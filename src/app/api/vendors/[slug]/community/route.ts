import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicVendorVisibilityFilter } from "@/lib/public-storefront";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { MobileAuthError } from "@/lib/mobile-auth";
import { requireCustomerSession } from "@/lib/server-auth";

const reply = (data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function handle(req:Request,ctx:{params:Promise<{slug:string}>}) {
  const write = req.method !== "GET";
  if(write && req.headers.get("origin") && req.headers.get("origin") !== new URL(req.url).origin) return reply({error:"Forbidden"},403);
  const {slug}=await ctx.params;
  const shop=await prisma.vendor.findFirst({where:{slug,...publicVendorVisibilityFilter},select:{id:true}});
  if(!shop)return reply({error:"Shop unavailable"},404);
  let userId:string|undefined;
  if(req.headers.has("authorization")){
    try {userId=(await requireMobileCustomer(req)).user.id;} catch(e){if(e instanceof MobileAuthError)return reply({error:e.message},e.status);throw e;}
  } else if(req.headers.has("cookie") || write) {
    const auth=await requireCustomerSession();
    if(!("error" in auth))userId=auth.session.user.id;
    else if(write)return reply({error:auth.error},auth.error==="Unauthorized"?401:403);
  }
  const vendorId=shop.id;
  if(write){
    if(!userId)return reply({error:"Login required"},401);
    const body=await req.json().catch(()=>null);
    if(typeof body?.follow!=="boolean")return reply({error:"Invalid follow preference"},400);
    if(body.follow)await prisma.shopFollow.createMany({data:[{vendorId,userId}],skipDuplicates:true});
    else await prisma.shopFollow.deleteMany({where:{vendorId,userId}});
  }
  const [followers,relation]=await Promise.all([prisma.shopFollow.count({where:{vendorId}}),userId?prisma.shopFollow.findUnique({where:{vendorId_userId:{vendorId,userId}},select:{userId:true}}):null]);
  return reply({followers,following:Boolean(relation)});
}
export const dynamic="force-dynamic";
export {handle as GET,handle as POST};
