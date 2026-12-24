# REPLIK Windows release build

This isolated branch is based on the validated pull request head and exists only to run the Windows installer pipeline without merging the pull request.

The installer build remains gated on the full `test` job.


Release pipeline assertions explicitly permit this dedicated branch; pull-request events remain excluded from installer builds.
