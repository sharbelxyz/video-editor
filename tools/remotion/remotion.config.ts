import {Config} from "@remotion/cli/config";
Config.setVideoImageFormat("png");
Config.setOverwriteOutput(true);
// x264 with tune=film, matching the rest of the pipeline: the hardware encoder
// starves flat areas of bits and strips the grain that hides block edges.
Config.setCodec("h264");
Config.setCrf(16);
