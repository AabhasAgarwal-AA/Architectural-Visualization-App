import puter from "@heyputer/puter.js";
import { IMAGE_MODEL, IMAGE_QUALITY, IMAGE_RENDER_RATIO, ROOMIFY_RENDER_PROMPT } from "./contants";


export const fetchAsDataUrl = async (url: string): Promise<string> => {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.statusText}`);
    }

    const blob = await response.blob();

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};

const logRenderedSize = async (dataUrl: string) => {
    if (typeof window === "undefined") return;

    try {
        const img = new Image();
        await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
            img.src = dataUrl;
        });
        console.info(`Render returned ${img.naturalWidth}x${img.naturalHeight} (requested ${IMAGE_QUALITY}, model ${IMAGE_MODEL})`);
    } catch {
        // diagnostics only
    }
};

export const generate3DView = async({ sourceImage }: Generate3DViewParams) => {
    const dataUrl = sourceImage.startsWith("data:") ? sourceImage : await fetchAsDataUrl(sourceImage);

    const base64Data = dataUrl.split(",")[1];
    const mimeType = dataUrl.split(";")[0].split(":")[1];
    if (!mimeType || !base64Data) {
        throw new Error('Invalid source image payload');
    }

    const buildOptions = (quality?: string) => ({
        model: IMAGE_MODEL,
        input_image: base64Data,
        input_image_mime_type: mimeType,
        ratio: IMAGE_RENDER_RATIO,
        ...(quality ? { quality } : {}),
    });

    let response;

    try {
        response = await puter.ai.txt2img(ROOMIFY_RENDER_PROMPT, buildOptions(IMAGE_QUALITY));
    } catch (error) {
        console.warn(`Render at ${IMAGE_QUALITY} failed, falling back to default quality: ${error}`);
        response = await puter.ai.txt2img(ROOMIFY_RENDER_PROMPT, buildOptions());
    }

    const rawImageUrl =
        typeof response === "string"
            ? response
            : (response as HTMLImageElement)?.src ?? null;

    if(!rawImageUrl){
        return {
            renderedImage: null, 
            renderedPath: undefined
        };
    }

    const renderedImage = rawImageUrl.startsWith("data:") ? rawImageUrl : await fetchAsDataUrl(rawImageUrl);

    await logRenderedSize(renderedImage);

    return {
        renderedImage,
        renderedPath: undefined
    }


}