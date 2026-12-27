/** Plain background removal for logos. Runs in the browser, so pixels never leave the device. */

export type Pixels = Pick<ImageData, "data" | "width" | "height">;
export type Color = [red: number, green: number, blue: number];

const MAX_DIMENSION = 1600;
/** RGB distance that still counts as background. Allows for JPEG noise. */
const TOLERANCE = 32;
/** How far anti-aliased edges reach into the logo, in pixels. */
const EDGE_REACH = 2;

function distance(data: Pixels["data"], pixel: number, color: Color) {
	const i = pixel * 4;
	return Math.hypot(
		data[i] - color[0],
		data[i + 1] - color[1],
		data[i + 2] - color[2],
	);
}

function getBorderPixels({ width, height }: Pixels) {
	const border: number[] = [];
	for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
	for (let y = 1; y < height - 1; y++) {
		border.push(y * width, y * width + width - 1);
	}
	return border;
}

/** Returns "transparent" or "mixed" when there is no plain colour to remove. */
export function findBackground(
	pixels: Pixels,
): Color | "transparent" | "mixed" {
	const { data } = pixels;
	const border = getBorderPixels(pixels);
	const opaque = border.filter((pixel) => data[pixel * 4 + 3] > 250);
	if (opaque.length < border.length * 0.8) return "transparent";

	const median = (channel: number) =>
		opaque.map((pixel) => data[pixel * 4 + channel]).sort((a, b) => a - b)[
			opaque.length >> 1
		];
	const color: Color = [median(0), median(1), median(2)];
	const matching = opaque.filter(
		(pixel) => distance(data, pixel, color) <= TOLERANCE,
	);
	return matching.length >= border.length * 0.8 ? color : "mixed";
}

export function removeBackground(
	{ data: source, width, height }: Pixels,
	background: Color,
	{ includeEnclosed }: { includeEnclosed: boolean },
) {
	const count = width * height;
	const data = new Uint8ClampedArray(source);
	const isBackground = new Uint8Array(count);
	for (let pixel = 0; pixel < count; pixel++) {
		if (distance(source, pixel, background) <= TOLERANCE) {
			isBackground[pixel] = 1;
		}
	}

	// Flood inwards from the border, so matching colours inside the logo stay.
	const cleared = new Uint8Array(count);
	const queue = new Uint32Array(count);
	let queued = 0;
	const visit = (pixel: number) => {
		if (!isBackground[pixel] || cleared[pixel]) return;
		cleared[pixel] = 1;
		queue[queued++] = pixel;
	};
	getBorderPixels({ data, width, height }).forEach(visit);
	for (let next = 0; next < queued; next++) {
		const pixel = queue[next];
		const x = pixel % width;
		if (x > 0) visit(pixel - 1);
		if (x < width - 1) visit(pixel + 1);
		if (pixel >= width) visit(pixel - width);
		if (pixel < count - width) visit(pixel + width);
	}

	let enclosed = 0;
	for (let pixel = 0; pixel < count; pixel++) {
		if (isBackground[pixel] && !cleared[pixel]) enclosed++;
	}
	const mask = includeEnclosed ? isBackground : cleared;

	for (let pixel = 0; pixel < count; pixel++) {
		if (mask[pixel]) {
			data[pixel * 4 + 3] = 0;
			continue;
		}

		// Edge pixels blend logo and background. Find the nearby pixel with the
		// most logo in it, then work out how much of that colour is in this one.
		const x = pixel % width;
		const y = (pixel - x) / width;
		let touchesBackground = false;
		let solid = pixel;
		let solidDistance = distance(source, pixel, background);
		const bottom = Math.min(height - 1, y + EDGE_REACH);
		const right = Math.min(width - 1, x + EDGE_REACH);
		for (let ny = Math.max(0, y - EDGE_REACH); ny <= bottom; ny++) {
			for (let nx = Math.max(0, x - EDGE_REACH); nx <= right; nx++) {
				const neighbour = ny * width + nx;
				if (mask[neighbour]) {
					touchesBackground = true;
					continue;
				}
				const neighbourDistance = distance(source, neighbour, background);
				if (neighbourDistance > solidDistance) {
					solid = neighbour;
					solidDistance = neighbourDistance;
				}
			}
		}
		if (!touchesBackground || solid === pixel) continue;

		// Skip pixels that are a separate logo colour rather than a blend.
		let coverage = 0;
		for (let channel = 0; channel < 3; channel++) {
			coverage +=
				(source[pixel * 4 + channel] - background[channel]) *
				(source[solid * 4 + channel] - background[channel]);
		}
		coverage /= solidDistance ** 2;
		const blend = background.map(
			(value, channel) =>
				value + (source[solid * 4 + channel] - value) * coverage,
		) as Color;
		if (coverage <= 0 || distance(source, pixel, blend) > TOLERANCE) continue;

		for (let channel = 0; channel < 3; channel++) {
			data[pixel * 4 + channel] = source[solid * 4 + channel];
		}
		data[pixel * 4 + 3] = Math.round(source[pixel * 4 + 3] * coverage);
	}

	return {
		pixels: { data, width, height },
		hasEnclosed: enclosed > count * 0.0002,
	};
}

export async function readPixels(file: File): Promise<Pixels> {
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(
		1,
		MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
	);
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) throw new Error("Canvas is unavailable.");
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	return context.getImageData(0, 0, canvas.width, canvas.height);
}

export function drawPixels(canvas: HTMLCanvasElement, pixels: Pixels) {
	canvas.width = pixels.width;
	canvas.height = pixels.height;
	const image = new ImageData(pixels.width, pixels.height);
	image.data.set(pixels.data);
	canvas.getContext("2d")?.putImageData(image, 0, 0);
}

export async function pixelsToPng(pixels: Pixels, name: string) {
	const canvas = document.createElement("canvas");
	drawPixels(canvas, pixels);
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, "image/png"),
	);
	if (!blob) throw new Error("Failed to save the logo.");
	return new File([blob], `${name.replace(/\.[^.]+$/, "") || "logo"}.png`, {
		type: "image/png",
	});
}
