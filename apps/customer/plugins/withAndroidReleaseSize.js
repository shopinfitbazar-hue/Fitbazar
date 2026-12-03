const fs = require("node:fs/promises");
const path = require("node:path");
const { withAppBuildGradle, withDangerousMod, withGradleProperties } = require("@expo/config-plugins");

const SIZE_BLOCK_MARKER = "fitbazar-android-release-size";

function withAndroidReleaseSize(config) {
  config = withDangerousMod(config, [
    "android",
    async (dangerousConfig) => {
      const wrapperPath = path.join(
        dangerousConfig.modRequest.platformProjectRoot,
        "gradle",
        "wrapper",
        "gradle-wrapper.properties",
      );
      const contents = await fs.readFile(wrapperPath, "utf8");
      const compatibleContents = contents.replace(
        /gradle-[0-9.]+-(?:all|bin)\.zip/,
        "gradle-8.13-bin.zip",
      );
      if (compatibleContents !== contents) {
        await fs.writeFile(wrapperPath, compatibleContents);
      }
      return dangerousConfig;
    },
  ]);

  config = withGradleProperties(config, (gradleConfig) => {
    const values = {
      "android.enableShrinkResourcesInReleaseBuilds": "false",
      "android.useLegacyPackaging": "false",
      reactNativeArchitectures: "arm64-v8a",
    };

    gradleConfig.modResults = gradleConfig.modResults.filter((item) => !("key" in item) || !values[item.key]);
    gradleConfig.modResults.push(
      ...Object.entries(values).map(([key, value]) => ({
        type: "property",
        key,
        value,
      })),
    );
    return gradleConfig;
  });

  return withAppBuildGradle(config, (gradleConfig) => {
    if (gradleConfig.modResults.language !== "groovy") return gradleConfig;
    if (gradleConfig.modResults.contents.includes(SIZE_BLOCK_MARKER)) return gradleConfig;

    const block = `
    // @generated begin ${SIZE_BLOCK_MARKER}
    splits {
        abi {
            enable true
            reset()
            include "arm64-v8a"
            universalApk false
        }
    }

    packagingOptions {
        resources {
            excludes += [
                "META-INF/AL2.0",
                "META-INF/LGPL2.1",
                "META-INF/LICENSE*",
                "META-INF/NOTICE*"
            ]
        }
    }
    // @generated end ${SIZE_BLOCK_MARKER}
`;

    gradleConfig.modResults.contents = gradleConfig.modResults.contents.replace(/android\s*\{/, (match) => `${match}${block}`);
    return gradleConfig;
  });
}

module.exports = withAndroidReleaseSize;
