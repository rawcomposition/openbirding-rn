import { receiveScreenshotUrl } from "@/lib/screenshot";

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (__DEV__ && receiveScreenshotUrl(path)) {
    // Returning nothing while running tells the router to ignore the link.
    return initial ? "/" : (null as unknown as string);
  }
  return path;
}
