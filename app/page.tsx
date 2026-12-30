import { HomepageContent } from "@/components/homepage-content";
import { getFastHomepageStories } from "@/lib/fast-homepage-feed";

export const revalidate = 60;

export default async function HomePage() {
  const stories = await getFastHomepageStories(39);
  return <HomepageContent stories={stories} />;
}
