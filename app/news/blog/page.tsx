import { redirect } from "next/navigation";
import { newsIndexHref } from "@/lib/news/posts";

export default function NewsBlogIndexRedirect() {
  redirect(newsIndexHref({ category: "blog" }));
}
