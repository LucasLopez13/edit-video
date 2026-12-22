package com.appmalu.videos;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/videos")
class VideoController {

	private final VideoRepository videos;

	VideoController(VideoRepository videos) {
		this.videos = videos;
	}

	@GetMapping
	List<Video> listar() {
		return videos.listar();
	}

}
