import axios from "axios";
import { Notice } from "obsidian";

export const getAccessToken = async (
	refreshToken: string,
	refreshAccessTokenURL: string,
	showError: boolean = false
) => {
	var response;
	await axios
		.post(refreshAccessTokenURL, {
			refreshToken,
		})
		.then((res) => {
			response = res.data;
		})
		.catch((err) => {
			if (err.code === "ERR_NETWORK" && showError) {
				new Notice("Oops! Network error :(");
				new Notice("Or maybe no refresh token provided?", 5000);
				response = "network_error";
			} else {
				response = "error";
			}
		});
	return response;
};
